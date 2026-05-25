"""
finance/services/analysis.py

Data-gathering helpers for the daily / weekly / monthly finance analysis
Celery tasks. Each returns a plain dict ready to be JSON-serialised and fed
to Claude as the user message. The prompts themselves live in the tasks.
"""

from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.db.models import Count, Sum
from django.utils import timezone

from finance.models import (
    Envelope,
    FinanceAnalysis,
    FinanceAnalysisKind,
    FinanceAnalysisStatus,
    FinanceCycle,
    FinanceTriggerEvent,
    FinancialCommitment,
    PreSpentLedger,
    RunwaySnapshot,
    Transaction,
    TransactionDirection,
    TransactionStatus,
)
from finance.services.runway import compute_snapshot

BUILDER_ENVELOPE_CATEGORIES = {"regulation", "savings", "buffer"}
PARASITE_ENVELOPE_CATEGORIES = {"leisure"}


def _day_range(d: date) -> tuple[datetime, datetime]:
    start = timezone.make_aware(datetime.combine(d, time.min))
    end = timezone.make_aware(datetime.combine(d, time.max))
    return start, end


def _tx_to_dict(tx: Transaction) -> dict:
    return {
        "id": tx.pk,
        "occurred_at": tx.occurred_at.isoformat(),
        "direction": tx.direction,
        "amount_kes": str(tx.amount_kes),
        "envelope": tx.envelope.name if tx.envelope else None,
        "counterparty": tx.counterparty,
        "payment_method": tx.payment_method,
        "alcohol_involved": tx.alcohol_involved,
        "social_context": tx.social_context,
        "mood": tx.mood,
        "note": tx.note,
        "location_class": tx.location_class,
    }


def _envelope_burn(envelope: Envelope, day_start: datetime, day_end: datetime) -> dict:
    spent_in_period = Transaction.objects.filter(
        envelope=envelope,
        direction=TransactionDirection.OUT,
        status=TransactionStatus.PAID,
        occurred_at__gte=day_start,
        occurred_at__lte=day_end,
    ).aggregate(total=Sum("amount_kes"))["total"] or Decimal("0")
    spent_to_date = Transaction.objects.filter(
        envelope=envelope,
        direction=TransactionDirection.OUT,
        status=TransactionStatus.PAID,
        occurred_at__lte=day_end,
    ).aggregate(total=Sum("amount_kes"))["total"] or Decimal("0")
    return {
        "name": envelope.name,
        "category": envelope.category,
        "allocated_kes": str(envelope.allocated_kes),
        "spent_in_period_kes": str(spent_in_period),
        "spent_to_date_kes": str(spent_to_date),
        "remaining_kes": str(envelope.allocated_kes - spent_to_date),
    }


def _safe_ratio(numerator: Decimal, denominator: Decimal) -> str | None:
    if denominator <= 0:
        return None
    return f"{(numerator / denominator):.2f}"


def _cycle_for_day(user, target_date: date) -> FinanceCycle | None:
    return FinanceCycle.objects.filter(
        user=user,
        cycle_start_date__lte=target_date,
        cycle_end_date__gte=target_date,
    ).first()


def _envelope_category_totals(tx_qs) -> dict[str, Decimal]:
    totals: dict[str, Decimal] = {}
    for tx in tx_qs:
        if (
            tx.direction != TransactionDirection.OUT
            or tx.status != TransactionStatus.PAID
            or not tx.envelope
        ):
            continue
        totals[tx.envelope.category] = (
            totals.get(tx.envelope.category, Decimal("0")) + tx.amount_kes
        )
    return totals


def gather_daily(user, context, target_date: date) -> dict:
    """Snapshot for a single day within a single job context."""
    day_start, day_end = _day_range(target_date)

    cycle = _cycle_for_day(user, target_date)

    tx_qs = (
        Transaction.objects.filter(
            cycle__user=user,
            context=context,
            occurred_at__gte=day_start,
            occurred_at__lte=day_end,
        )
        .order_by("occurred_at")
        .select_related("envelope")
    )

    transactions = [_tx_to_dict(tx) for tx in tx_qs]

    envelope_burns = []
    if cycle:
        envelopes = Envelope.objects.filter(cycle=cycle, context=context)
        for env in envelopes:
            burn = _envelope_burn(env, day_start, day_end)
            if Decimal(burn["spent_in_period_kes"]) > 0 or env.is_fixed:
                envelope_burns.append(burn)

    triggers = list(
        FinanceTriggerEvent.objects.filter(
            user=user,
            raised_at__gte=day_start,
            raised_at__lte=day_end,
        ).values("kind", "raised_at", "evidence", "actioned")
    )
    for t in triggers:
        t["raised_at"] = t["raised_at"].isoformat()

    runway = None
    if cycle:
        snap = RunwaySnapshot.objects.filter(cycle=cycle, snapshot_date=target_date).first()
        if not snap:
            snap = compute_snapshot(cycle, target_date)
        runway = {
            "days_remaining_in_cycle": snap.days_remaining_in_cycle,
            "total_spent_kes": str(snap.total_spent_kes),
            "rolling_3d_burn_kes": str(snap.rolling_3d_burn_kes),
            "days_of_runway": str(snap.days_of_runway),
            "risk_state": snap.risk_state,
        }

    previous_summaries = list(
        FinanceAnalysis.objects.filter(
            user=user,
            context=context,
            kind=FinanceAnalysisKind.DAILY,
            status=FinanceAnalysisStatus.OK,
            period_start__lt=target_date,
        )
        .order_by("-period_start")
        .values("period_start", "summary")[:3]
    )
    for s in previous_summaries:
        s["period_start"] = s["period_start"].isoformat()

    return {
        "target_date": target_date.isoformat(),
        "context_slug": context.slug,
        "context_name": context.name,
        "cycle": {
            "cycle_start_date": cycle.cycle_start_date.isoformat() if cycle else None,
            "cycle_end_date": cycle.cycle_end_date.isoformat() if cycle else None,
        },
        "transactions": transactions,
        "transaction_count": len(transactions),
        "envelope_burns": envelope_burns,
        "trigger_events": triggers,
        "runway": runway,
        "previous_summaries": previous_summaries,
    }


def gather_weekly(user, context, week_start: date, week_end: date | None = None) -> dict:
    """Snapshot for the window week_start..week_end (defaults to +6 days for a full week)."""
    if week_end is None:
        week_end = week_start + timedelta(days=6)
    period_start_dt, _ = _day_range(week_start)
    _, period_end_dt = _day_range(week_end)
    cycle = _cycle_for_day(user, week_end)

    tx_qs = Transaction.objects.filter(
        cycle__user=user,
        context=context,
        occurred_at__gte=period_start_dt,
        occurred_at__lte=period_end_dt,
    ).select_related("envelope")

    by_category: dict[str, Decimal] = {}
    by_envelope: dict[str, Decimal] = {}
    alcohol_out_count = 0
    total_out = Decimal("0")
    total_in = Decimal("0")
    for tx in tx_qs:
        if tx.direction == TransactionDirection.OUT and tx.status == TransactionStatus.PAID:
            total_out += tx.amount_kes
            if tx.envelope:
                by_envelope[tx.envelope.name] = (
                    by_envelope.get(tx.envelope.name, Decimal("0")) + tx.amount_kes
                )
                by_category[tx.envelope.category] = (
                    by_category.get(tx.envelope.category, Decimal("0")) + tx.amount_kes
                )
            if tx.alcohol_involved:
                alcohol_out_count += 1
        if tx.direction == TransactionDirection.IN and tx.status == TransactionStatus.PAID:
            total_in += tx.amount_kes

    triggers = list(
        FinanceTriggerEvent.objects.filter(
            user=user,
            raised_at__gte=period_start_dt,
            raised_at__lte=period_end_dt,
        )
        .values("kind")
        .annotate(n=Count("id"))
    )

    prespent_promised = list(
        PreSpentLedger.objects.filter(
            user=user,
            promised_at__gte=period_start_dt,
            promised_at__lte=period_end_dt,
        ).values(
            "id",
            "promised_to_label",
            "amount_kes",
            "alcohol_involved",
            "context_tag",
            "cooldown_state",
        )
    )
    for p in prespent_promised:
        p["amount_kes"] = str(p["amount_kes"])

    commitments = list(
        FinancialCommitment.objects.filter(user=user, context=context, status="active").values(
            "id", "name", "kind", "monthly_amount_kes", "total_amount_kes"
        )
    )
    for c in commitments:
        c["monthly_amount_kes"] = str(c["monthly_amount_kes"])
        if c["total_amount_kes"] is not None:
            c["total_amount_kes"] = str(c["total_amount_kes"])

    commitment_progress = []
    if cycle:
        cycle_days = max(1, (cycle.cycle_end_date - cycle.cycle_start_date).days + 1)
        elapsed_days = min(
            cycle_days,
            max(1, (min(week_end, cycle.cycle_end_date) - cycle.cycle_start_date).days + 1),
        )
        expected_progress_ratio = Decimal(elapsed_days) / Decimal(cycle_days)

        for commitment in FinancialCommitment.objects.filter(
            user=user, context=context, status="active"
        ):
            env = Envelope.objects.filter(cycle=cycle, commitment=commitment).first()
            cycle_spent = Decimal("0")
            week_spent = Decimal("0")
            if env:
                cycle_spent = Transaction.objects.filter(
                    envelope=env,
                    direction=TransactionDirection.OUT,
                    status=TransactionStatus.PAID,
                ).aggregate(total=Sum("amount_kes"))["total"] or Decimal("0")
                week_spent = Transaction.objects.filter(
                    envelope=env,
                    direction=TransactionDirection.OUT,
                    status=TransactionStatus.PAID,
                    occurred_at__gte=period_start_dt,
                    occurred_at__lte=period_end_dt,
                ).aggregate(total=Sum("amount_kes"))["total"] or Decimal("0")

            monthly_amount = commitment.monthly_amount_kes or Decimal("0")
            expected_by_now = (monthly_amount * expected_progress_ratio).quantize(Decimal("0.01"))
            commitment_progress.append(
                {
                    "id": commitment.id,
                    "name": commitment.name,
                    "monthly_amount_kes": str(monthly_amount),
                    "week_spent_kes": str(week_spent),
                    "cycle_spent_kes": str(cycle_spent),
                    "expected_by_now_kes": str(expected_by_now),
                    "progress_ratio": _safe_ratio(cycle_spent, monthly_amount),
                    "slipping": cycle_spent < expected_by_now,
                }
            )

    honoured_count = sum(
        1 for promised in prespent_promised if promised["cooldown_state"] == "honoured"
    )
    promised_count = len(prespent_promised)

    category_totals = _envelope_category_totals(tx_qs)
    # Heuristic until a dedicated builder/parasite classification exists in the schema.
    builder_total = sum(
        (category_totals.get(cat, Decimal("0")) for cat in BUILDER_ENVELOPE_CATEGORIES),
        Decimal("0"),
    )
    parasite_total = sum(
        (category_totals.get(cat, Decimal("0")) for cat in PARASITE_ENVELOPE_CATEGORIES),
        Decimal("0"),
    )

    previous_summaries = list(
        FinanceAnalysis.objects.filter(
            user=user,
            context=context,
            kind__in=[FinanceAnalysisKind.DAILY, FinanceAnalysisKind.WEEKLY],
            status=FinanceAnalysisStatus.OK,
            period_start__gte=week_start - timedelta(days=14),
            period_start__lt=week_start,
        )
        .order_by("-period_start")
        .values("kind", "period_start", "summary")[:7]
    )
    for s in previous_summaries:
        s["period_start"] = s["period_start"].isoformat()

    return {
        "week_start": week_start.isoformat(),
        "week_end": week_end.isoformat(),
        "context_slug": context.slug,
        "context_name": context.name,
        "total_out_kes": str(total_out),
        "total_in_kes": str(total_in),
        "alcohol_out_count": alcohol_out_count,
        "transaction_count": tx_qs.count(),
        "by_category_kes": {k: str(v) for k, v in by_category.items()},
        "by_envelope_kes": {k: str(v) for k, v in by_envelope.items()},
        "trigger_events": list(triggers),
        "prespent_promised": prespent_promised,
        "prespent_honour_rate": {
            "promised_count": promised_count,
            "honoured_count": honoured_count,
            "ratio": _safe_ratio(Decimal(honoured_count), Decimal(promised_count)),
        },
        "active_commitments": commitments,
        "commitment_progress": commitment_progress,
        "builder_vs_parasite": {
            "builder_categories": sorted(BUILDER_ENVELOPE_CATEGORIES),
            "parasite_categories": sorted(PARASITE_ENVELOPE_CATEGORIES),
            "builder_spend_kes": str(builder_total),
            "parasite_spend_kes": str(parasite_total),
            "ratio": _safe_ratio(builder_total, parasite_total),
        },
        "previous_summaries": previous_summaries,
    }


def gather_monthly(user, context, cycle: FinanceCycle) -> dict:
    """Snapshot for a full paycheck cycle (25th -> 24th) within a context."""
    period_start_dt, _ = _day_range(cycle.cycle_start_date)
    _, period_end_dt = _day_range(cycle.cycle_end_date)

    tx_qs = Transaction.objects.filter(
        cycle=cycle,
        context=context,
    ).select_related("envelope")

    envelopes = list(Envelope.objects.filter(cycle=cycle, context=context))
    envelope_final = []
    for env in envelopes:
        spent = Transaction.objects.filter(
            envelope=env,
            direction=TransactionDirection.OUT,
            status=TransactionStatus.PAID,
        ).aggregate(total=Sum("amount_kes"))["total"] or Decimal("0")
        envelope_final.append(
            {
                "name": env.name,
                "category": env.category,
                "allocated_kes": str(env.allocated_kes),
                "spent_kes": str(spent),
                "remaining_kes": str(env.allocated_kes - spent),
                "overspent": spent > env.allocated_kes,
            }
        )

    total_out = sum(
        (
            tx.amount_kes
            for tx in tx_qs
            if tx.direction == TransactionDirection.OUT and tx.status == TransactionStatus.PAID
        ),
        Decimal("0"),
    )
    total_in = sum(
        (
            tx.amount_kes
            for tx in tx_qs
            if tx.direction == TransactionDirection.IN and tx.status == TransactionStatus.PAID
        ),
        Decimal("0"),
    )

    triggers = list(
        FinanceTriggerEvent.objects.filter(
            user=user,
            raised_at__gte=period_start_dt,
            raised_at__lte=period_end_dt,
        )
        .values("kind")
        .annotate(n=Count("id"))
    )

    prespent_total = PreSpentLedger.objects.filter(
        user=user,
        promised_at__gte=period_start_dt,
        promised_at__lte=period_end_dt,
    )
    prespent_count = prespent_total.count()
    prespent_honoured = prespent_total.exclude(linked_transaction__isnull=True).count()
    prespent_drunk = prespent_total.filter(context_tag="drunk_promise").count()

    commitments = []
    cycle_days = max(1, (cycle.cycle_end_date - cycle.cycle_start_date).days + 1)
    elapsed_days = cycle_days
    expected_progress_ratio = Decimal(elapsed_days) / Decimal(cycle_days)
    for commitment in FinancialCommitment.objects.filter(
        user=user, context=context, status="active"
    ):
        env = Envelope.objects.filter(cycle=cycle, commitment=commitment).first()
        cycle_spent = Decimal("0")
        if env:
            cycle_spent = Transaction.objects.filter(
                envelope=env,
                direction=TransactionDirection.OUT,
                status=TransactionStatus.PAID,
            ).aggregate(total=Sum("amount_kes"))["total"] or Decimal("0")
        monthly_amount = commitment.monthly_amount_kes or Decimal("0")
        expected_by_now = (monthly_amount * expected_progress_ratio).quantize(Decimal("0.01"))
        commitments.append(
            {
                "id": commitment.id,
                "name": commitment.name,
                "monthly_amount_kes": str(monthly_amount),
                "cycle_spent_kes": str(cycle_spent),
                "expected_by_now_kes": str(expected_by_now),
                "progress_ratio": _safe_ratio(cycle_spent, monthly_amount),
                "slipping": cycle_spent < expected_by_now,
            }
        )

    debt_paid = tx_qs.filter(
        direction=TransactionDirection.OUT, status=TransactionStatus.PAID
    ).filter(debt__isnull=False).aggregate(total=Sum("amount_kes"))["total"] or Decimal("0")
    savings_buffer_spend = sum(
        (
            Decimal(env["spent_kes"])
            for env in envelope_final
            if env["category"] in {"savings", "buffer"}
        ),
        Decimal("0"),
    )
    builder_substitutes = list(
        user.regulation_substitutes.filter(
            category="builder",
            purchased_on__gte=cycle.cycle_start_date,
            purchased_on__lte=cycle.cycle_end_date,
        ).values("name", "amount_kes", "purchased_on")
    )
    for substitute in builder_substitutes:
        substitute["amount_kes"] = str(substitute["amount_kes"])
        substitute["purchased_on"] = (
            substitute["purchased_on"].isoformat() if substitute["purchased_on"] else None
        )

    builder_inactive_trigger_count = sum(
        1 for trigger in triggers if trigger["kind"] == "builder_inactive"
    )

    previous_monthly = list(
        FinanceAnalysis.objects.filter(
            user=user,
            context=context,
            kind=FinanceAnalysisKind.MONTHLY,
            status=FinanceAnalysisStatus.OK,
        )
        .order_by("-period_start")
        .values("period_start", "summary")[:3]
    )
    for s in previous_monthly:
        s["period_start"] = s["period_start"].isoformat()

    return {
        "cycle_start_date": cycle.cycle_start_date.isoformat(),
        "cycle_end_date": cycle.cycle_end_date.isoformat(),
        "context_slug": context.slug,
        "context_name": context.name,
        "total_out_kes": str(total_out),
        "total_in_kes": str(total_in),
        "net_kes": str(total_in - total_out),
        "transaction_count": tx_qs.count(),
        "envelopes": envelope_final,
        "trigger_events": list(triggers),
        "prespent": {
            "promised_count": prespent_count,
            "honoured_count": prespent_honoured,
            "honour_rate": _safe_ratio(Decimal(prespent_honoured), Decimal(prespent_count)),
            "drunk_promise_count": prespent_drunk,
        },
        "commitment_progress": commitments,
        "global_objectives": {
            "savings_and_buffer_kes": str(savings_buffer_spend),
            "debt_paid_kes": str(debt_paid),
            "builder_substitutes": builder_substitutes,
            "builder_inactive_trigger_count": builder_inactive_trigger_count,
        },
        "previous_monthly_summaries": previous_monthly,
    }


def contexts_with_activity_on(user, target_date: date):
    """Return JobContexts that had at least one transaction on target_date."""
    from core.models import JobContext

    day_start, day_end = _day_range(target_date)
    context_ids = (
        Transaction.objects.filter(
            cycle__user=user,
            occurred_at__gte=day_start,
            occurred_at__lte=day_end,
        )
        .values_list("context_id", flat=True)
        .distinct()
    )
    return list(JobContext.objects.filter(pk__in=[cid for cid in context_ids if cid]))


def contexts_with_activity_between(user, start: date, end: date):
    """Return JobContexts with transactions in the inclusive date range."""
    from core.models import JobContext

    start_dt, _ = _day_range(start)
    _, end_dt = _day_range(end)
    context_ids = (
        Transaction.objects.filter(
            cycle__user=user,
            occurred_at__gte=start_dt,
            occurred_at__lte=end_dt,
        )
        .values_list("context_id", flat=True)
        .distinct()
    )
    return list(JobContext.objects.filter(pk__in=[cid for cid in context_ids if cid]))
