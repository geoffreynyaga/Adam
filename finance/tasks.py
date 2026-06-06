"""
finance/tasks.py

Celery tasks for the finance analysis pipeline.

Schedule (configured in ADAM/settings/base.py under CELERY_BEAT_SCHEDULE):
- daily   : 23:50 EAT every day         -> Sonnet, per-context
- weekly  : 23:50 EAT every Sunday      -> Opus with thinking, per-context
- monthly : 22:00 EAT on cycle close    -> Opus with thinking, per-context

Each top-level task is a dispatcher: it finds the contexts that had activity
in the period and enqueues one per-context subtask. The subtask calls Claude,
writes the FinanceAnalysis row, and mirrors the body to a markdown file under
media/notes/<email>/<notes_folder>/Finances/.
"""

import json
import logging
from datetime import date, timedelta

import anthropic
from celery import shared_task
from decouple import config
from django.contrib.auth import get_user_model
from django.utils import timezone

from core.models import JobContext
from core.notes import context_prefix, write_note
from finance.models import (
    CycleStatus,
    FinanceAnalysis,
    FinanceAnalysisDirtyPeriod,
    FinanceAnalysisDirtyPeriodStatus,
    FinanceAnalysisKind,
    FinanceAnalysisStatus,
    FinanceCycle,
)
from finance.services.analysis import (
    contexts_with_activity_between,
    contexts_with_activity_on,
    gather_daily,
    gather_monthly,
    gather_weekly,
)

logger = logging.getLogger(__name__)
User = get_user_model()


# ─── Prompts ────────────────────────────────────────────────────────────────

DAILY_SYSTEM_PROMPT = """You are ADAM's finance coach for one user with severe ADHD.

You receive a JSON snapshot of ONE day's money activity within ONE job context (job a, job b, or personal).

Produce a terse markdown report. No flattery. No filler. No em-dashes.

Structure:
- One opening sentence summarising the day in that context.
- `## What moved` -- bulleted list of notable transactions (skip rent-like fixed boring ones).
- `## Warnings` -- any alcohol out-of-home, cash advances, envelope overspend, runway risk state shifts. Omit the section if nothing to warn.
- `## Tip` -- exactly ONE sentence of behavioural nudge or observation. Omit if there is nothing useful to say.

First line MUST be `STATUS: normal|heavy|critical` followed by the content on the next lines.

Rules:
- Never use shame language ("you failed", "you missed").
- Never use emojis.
- Never use em-dashes.
- Keep the whole thing under 180 words.
"""

WEEKLY_SYSTEM_PROMPT = """You are ADAM's finance coach for one user with severe ADHD.

You receive a JSON snapshot of ONE week's money activity within ONE job context (canonical, precision_drones, or personal), plus the last few daily summaries for extra colour.

Produce a terse markdown report. Think before you write.

Structure:
- One opening sentence about the week's shape in this context.
- `## Envelopes burning hot` -- any envelope that burned through more than 70% of its allocation or is overspent. Cite numbers.
- `## Patterns` -- any recurring behaviour worth naming. Alcohol-out repeats. Weekend spikes. Promise-to-honour gaps. Cross-reference the previous_summaries so you sound like you remember.
- `## Warnings` -- triggers fired, commitments slipping, pre-spent promises with drunk_promise tags pending review.
- `## Recommendation` -- exactly ONE concrete action for next week. One sentence.

First line MUST be `STATUS: normal|heavy|critical`.

Rules:
- Never use shame language.
- Never use emojis.
- Never use em-dashes.
- Never reveal internal thinking to the user.
- Keep the whole thing under 350 words.
"""

MONTHLY_SYSTEM_PROMPT = """You are ADAM's finance coach for one user with severe ADHD.

You receive a JSON snapshot of a full paycheck cycle (25th-to-24th) for ONE job context, plus the last three monthly summaries.

Produce a terse markdown closing report. Think carefully before writing.

Structure:
- One opening sentence naming the character of this cycle.
- `## By the numbers` -- total in, total out, net, overspent envelopes count, triggers fired count. 5 lines max.
- `## What held` -- envelopes or commitments that stayed on track.
- `## What cracked` -- envelopes that overspent, repeat trigger kinds, drunk promises logged.
- `## Against global objectives` -- how this cycle moved you toward or away from savings, debt reduction, or builder-identity work. Reference previous_monthly_summaries for trend.
- `## One change for next cycle` -- ONE concrete adjustment. One sentence.

First line MUST be `STATUS: normal|heavy|critical`.

Rules:
- Never use shame language.
- Never use emojis.
- Never use em-dashes.
- Never reveal internal thinking.
- Keep the whole thing under 500 words.
"""


# ─── Shared Claude call helper ──────────────────────────────────────────────


def _call_claude(
    system_prompt: str, user_message: str, model: str, max_tokens: int, thinking_budget: int | None
) -> dict:
    """Returns {'text': full_text, 'cost_usd': Decimal-as-str, 'model': model}."""
    if config("IS_CLAUDE_TESTING", default=False, cast=bool):
        return {
            "text": "STATUS: normal\nMock response for testing.\n\n## What moved\n- Nothing real — test mode.\n",
            "cost_usd": "0.0000",
            "model": model,
        }

    client = anthropic.Anthropic(api_key=str(config("ANTHROPIC_API_KEY")))
    kwargs = {
        "model": model,
        "max_tokens": max_tokens,
        "system": system_prompt,
        "messages": [{"role": "user", "content": user_message}],
    }
    if thinking_budget:
        kwargs["thinking"] = {"type": "enabled", "budget_tokens": thinking_budget}

    response = client.messages.create(**kwargs)

    full_text = ""
    for block in response.content:
        if getattr(block, "type", None) == "text":
            full_text += block.text

    usage = response.usage
    input_cost_per_mtok = {
        "claude-sonnet-4-6": 3.0,
        "claude-opus-4-7": 15.0,
    }.get(model, 3.0)
    output_cost_per_mtok = {
        "claude-sonnet-4-6": 15.0,
        "claude-opus-4-7": 75.0,
    }.get(model, 15.0)
    input_tokens = getattr(usage, "input_tokens", 0) + getattr(
        usage, "cache_creation_input_tokens", 0
    )
    output_tokens = getattr(usage, "output_tokens", 0)
    cost_usd = (input_tokens / 1_000_000) * input_cost_per_mtok + (
        output_tokens / 1_000_000
    ) * output_cost_per_mtok

    return {
        "text": full_text.strip(),
        "cost_usd": f"{cost_usd:.4f}",
        "model": model,
    }


def _parse_status_line(text: str) -> tuple[str, str]:
    """Return (status, body_without_status_line). Defaults to 'normal'."""
    lines = text.splitlines()
    if lines and lines[0].upper().startswith("STATUS:"):
        raw = lines[0].split(":", 1)[1].strip().lower()
        status = raw if raw in ("normal", "heavy", "critical") else "normal"
        return status, "\n".join(lines[1:]).lstrip()
    return "normal", text


def _summary_headline(body_md: str) -> str:
    """First non-empty line of the body, stripped of markdown markers."""
    for line in body_md.splitlines():
        stripped = line.strip().lstrip("#").strip()
        if stripped:
            return stripped[:240]
    return ""


def _write_markdown_mirror(
    user, context, kind: str, period_start: date, body_md: str, status: str
) -> str:
    """Write body_md under notes/<email>/<notes_folder>/Finances/. Returns the saved relative path."""
    try:
        prefix = context_prefix(user, context)
    except ValueError:
        logger.warning(
            'finance analysis: context "%s" has no notes_folder — skipping markdown mirror',
            context.slug,
        )
        return ""

    filename = f"{period_start.isoformat()}-{kind}.md"
    relative_path = f"{prefix}/Finances/{filename}"

    header = (
        f"---\n"
        f"kind: {kind}\n"
        f"context: {context.slug}\n"
        f"period_start: {period_start.isoformat()}\n"
        f"status: {status}\n"
        f"generated_at: {timezone.now().isoformat()}\n"
        f"---\n\n"
    )
    write_note(relative_path, header + body_md, overwrite=True)
    return relative_path


# ─── Per-context run helpers ────────────────────────────────────────────────


def _run_analysis(
    user,
    context,
    kind: str,
    period_start: date,
    period_end: date,
    system_prompt: str,
    snapshot: dict,
    model: str,
    max_tokens: int,
    thinking_budget: int | None,
) -> FinanceAnalysis:
    """Core work shared by daily / weekly / monthly subtasks."""
    analysis, created = FinanceAnalysis.objects.get_or_create(
        user=user,
        kind=kind,
        context=context,
        period_start=period_start,
        defaults={
            "period_end": period_end,
        },
    )
    if not created and analysis.status != FinanceAnalysisStatus.RUNNING:
        analysis.retry_count = (analysis.retry_count or 0) + 1

    analysis.period_end = period_end
    analysis.status = FinanceAnalysisStatus.RUNNING
    analysis.completed_at = None
    analysis.save(update_fields=["period_end", "status", "retry_count", "completed_at"])

    user_message = (
        f"Here is the {kind} snapshot as JSON:\n\n```json\n"
        f"{json.dumps(snapshot, indent=2, default=str)}\n"
        f"```\n\nProduce the markdown report now."
    )

    result = _call_claude(system_prompt, user_message, model, max_tokens, thinking_budget)
    status_tag, body_md = _parse_status_line(result["text"])

    file_path = _write_markdown_mirror(user, context, kind, period_start, body_md, status_tag)

    analysis.status = FinanceAnalysisStatus.OK
    analysis.body_md = body_md
    analysis.summary = _summary_headline(body_md)
    analysis.file_path = file_path
    analysis.model_used = result["model"]
    analysis.cost_usd = result["cost_usd"]
    analysis.data_snapshot = snapshot
    analysis.error_detail = {}
    analysis.completed_at = timezone.now()
    # Note: retry_count is NOT reset on success so the history is preserved.
    analysis.save()
    return analysis


# ─── Daily ──────────────────────────────────────────────────────────────────


@shared_task(
    name="finance.run_daily_analysis",
    bind=True,
    max_retries=3,
    default_retry_delay=60,
)
def run_daily_analysis(self, user_id: int, context_id: int, date_iso: str):
    user = User.objects.get(pk=user_id)
    context = JobContext.objects.get(pk=context_id)
    target_date = date.fromisoformat(date_iso)

    try:
        snapshot = gather_daily(user, context, target_date)
        _run_analysis(
            user=user,
            context=context,
            kind=FinanceAnalysisKind.DAILY,
            period_start=target_date,
            period_end=target_date,
            system_prompt=DAILY_SYSTEM_PROMPT,
            snapshot=snapshot,
            model="claude-sonnet-4-6",
            max_tokens=800,
            thinking_budget=None,
        )
    except Exception as exc:
        logger.error(
            "finance daily analysis failed user=%d context=%s date=%s: %s",
            user_id,
            context.slug,
            date_iso,
            exc,
            exc_info=True,
        )
        _record_failure(user, context, FinanceAnalysisKind.DAILY, target_date, target_date, exc)
        raise self.retry(exc=exc) from exc


@shared_task(name="finance.dispatch_daily_analyses")
def dispatch_daily_analyses():
    """Beat entry: for today's activity, enqueue one daily run per active context."""
    today = date.today()
    for user in User.objects.filter(is_active=True):
        contexts = contexts_with_activity_on(user, today)
        for ctx in contexts:
            run_daily_analysis.delay(user.pk, ctx.pk, today.isoformat())
        logger.info("finance: dispatched %d daily analyses for user=%d", len(contexts), user.pk)


@shared_task(name="finance.redispatch_daily_for_date")
def redispatch_daily_for_date(user_id: int, date_iso: str):
    """Re-run the daily analysis for a past date after a backfilled transaction was saved.

    Called via apply_async(countdown=600) so that multiple backfilled saves within
    a 10-minute window collapse into a single Claude call.
    """
    user = User.objects.get(pk=user_id)
    affected_date = date.fromisoformat(date_iso)
    contexts = contexts_with_activity_on(user, affected_date)
    for ctx in contexts:
        run_daily_analysis.delay(user.pk, ctx.pk, affected_date.isoformat())
    logger.info(
        "finance: re-dispatched %d daily analyses for user=%d date=%s",
        len(contexts),
        user_id,
        date_iso,
    )


# ─── Weekly ─────────────────────────────────────────────────────────────────


@shared_task(
    name="finance.run_weekly_analysis",
    bind=True,
    max_retries=3,
    default_retry_delay=120,
)
def run_weekly_analysis(
    self, user_id: int, context_id: int, week_start_iso: str, week_end_iso: str | None = None
):
    user = User.objects.get(pk=user_id)
    context = JobContext.objects.get(pk=context_id)
    week_start = date.fromisoformat(week_start_iso)
    week_end = date.fromisoformat(week_end_iso) if week_end_iso else week_start + timedelta(days=6)

    try:
        snapshot = gather_weekly(user, context, week_start, week_end)
        _run_analysis(
            user=user,
            context=context,
            kind=FinanceAnalysisKind.WEEKLY,
            period_start=week_start,
            period_end=week_end,
            system_prompt=WEEKLY_SYSTEM_PROMPT,
            snapshot=snapshot,
            model="claude-sonnet-4-6",
            max_tokens=1600,
            thinking_budget=None,
        )
    except Exception as exc:
        logger.error(
            "finance weekly analysis failed user=%d context=%s week=%s: %s",
            user_id,
            context.slug,
            week_start_iso,
            exc,
            exc_info=True,
        )
        _record_failure(user, context, FinanceAnalysisKind.WEEKLY, week_start, week_end, exc)
        raise self.retry(exc=exc) from exc


@shared_task(name="finance.dispatch_weekly_analyses")
def dispatch_weekly_analyses():
    """Beat entry: Sunday 23:50 EAT. Week window is Mon..Sun, clamped to cycle start.

    If the cycle started mid-week (e.g. Wednesday the 25th), the first Sunday
    analysis covers cycle_start..Sunday instead of Monday..Sunday so that no
    pre-cycle days bleed into the report.
    """
    today = date.today()
    calendar_week_start = today - timedelta(days=6)  # Monday

    for user in User.objects.filter(is_active=True):
        cycle = (
            FinanceCycle.objects.filter(
                user=user,
                status=CycleStatus.OPEN,
                cycle_start_date__lte=today,
                cycle_end_date__gte=today,
            )
            .order_by("-cycle_start_date")
            .first()
        )

        week_start = (
            max(calendar_week_start, cycle.cycle_start_date) if cycle else calendar_week_start
        )

        contexts = contexts_with_activity_between(user, week_start, today)
        for ctx in contexts:
            run_weekly_analysis.delay(user.pk, ctx.pk, week_start.isoformat())
        logger.info("finance: dispatched %d weekly analyses for user=%d", len(contexts), user.pk)


# ─── Monthly ────────────────────────────────────────────────────────────────


@shared_task(
    name="finance.run_monthly_analysis",
    bind=True,
    max_retries=3,
    default_retry_delay=300,
)
def run_monthly_analysis(self, user_id: int, context_id: int, cycle_id: int):
    user = User.objects.get(pk=user_id)
    context = JobContext.objects.get(pk=context_id)
    cycle = FinanceCycle.objects.get(pk=cycle_id)

    try:
        snapshot = gather_monthly(user, context, cycle)
        _run_analysis(
            user=user,
            context=context,
            kind=FinanceAnalysisKind.MONTHLY,
            period_start=cycle.cycle_start_date,
            period_end=cycle.cycle_end_date,
            system_prompt=MONTHLY_SYSTEM_PROMPT,
            snapshot=snapshot,
            model="claude-sonnet-4-6",
            max_tokens=2200,
            thinking_budget=None,
        )
    except Exception as exc:
        logger.error(
            "finance monthly analysis failed user=%d context=%s cycle=%d: %s",
            user_id,
            context.slug,
            cycle_id,
            exc,
            exc_info=True,
        )
        _record_failure(
            user,
            context,
            FinanceAnalysisKind.MONTHLY,
            cycle.cycle_start_date,
            cycle.cycle_end_date,
            exc,
        )
        raise self.retry(exc=exc) from exc


@shared_task(name="finance.dispatch_monthly_analyses")
def dispatch_monthly_analyses():
    """Beat entry: runs nightly at 22:00 EAT. Self-gates to only fire on cycle close date (24th)."""
    today = date.today()
    for user in User.objects.filter(is_active=True):
        cycle = FinanceCycle.objects.filter(user=user, cycle_end_date=today).first()
        if not cycle:
            continue
        contexts = contexts_with_activity_between(
            user, cycle.cycle_start_date, cycle.cycle_end_date
        )
        for ctx in contexts:
            run_monthly_analysis.delay(user.pk, ctx.pk, cycle.pk)
        logger.info(
            "finance: dispatched %d monthly analyses for user=%d cycle=%d",
            len(contexts),
            user.pk,
            cycle.pk,
        )


# ─── Failure recording ──────────────────────────────────────────────────────


def _record_failure(user, context, kind: str, period_start: date, period_end: date, exc: Exception):
    """Upsert the FinanceAnalysis row with failed status so the UI can show retry."""
    FinanceAnalysis.objects.update_or_create(
        user=user,
        kind=kind,
        context=context,
        period_start=period_start,
        defaults={
            "period_end": period_end,
            "status": FinanceAnalysisStatus.FAILED,
            "error_detail": {
                "exception": exc.__class__.__name__,
                "message": str(exc)[:2000],
                "at": timezone.now().isoformat(),
            },
            "completed_at": timezone.now(),
        },
    )


# ─── Cycle rollover ─────────────────────────────────────────────────────────


def _trigger_cycle_close_tasks(cycle: FinanceCycle) -> None:
    """Enqueue all analysis tasks that must run when a cycle closes."""
    dispatch_monthly_analyses_for_cycle.delay(cycle.pk)
    dispatch_weekly_analyses_for_cycle.delay(cycle.pk)


@shared_task(name="finance.rollover_cycle")
def rollover_cycle():
    """Beat entry: 00:05 EAT on the 25th. Closes any cycles that ended yesterday and opens the next one."""
    from finance.services.cycle import open_cycle

    yesterday = date.today() - timedelta(days=1)
    expiring = FinanceCycle.objects.filter(
        status=CycleStatus.OPEN,
        cycle_end_date=yesterday,
    ).select_related("user")

    for cycle in expiring:
        cycle.status = CycleStatus.CLOSED
        cycle.closed_at = timezone.now()
        cycle.save(update_fields=["status", "closed_at"])
        _trigger_cycle_close_tasks(cycle)
        new_cycle = open_cycle(cycle.user)
        logger.info(
            "finance: rolled over cycle %d -> %d for user=%d", cycle.pk, new_cycle.pk, cycle.user_id
        )


@shared_task(name="finance.dispatch_monthly_analyses_for_cycle")
def dispatch_monthly_analyses_for_cycle(cycle_id: int):
    """Trigger monthly analysis for a specific closed cycle (manual or auto close)."""
    cycle = FinanceCycle.objects.select_related("user").get(pk=cycle_id)
    contexts = contexts_with_activity_between(
        cycle.user, cycle.cycle_start_date, cycle.cycle_end_date
    )
    for ctx in contexts:
        run_monthly_analysis.delay(cycle.user_id, ctx.pk, cycle.pk)
    logger.info("finance: dispatched %d monthly analyses for cycle=%d", len(contexts), cycle_id)


@shared_task(name="finance.dispatch_weekly_analyses_for_cycle")
def dispatch_weekly_analyses_for_cycle(cycle_id: int):
    """Run weekly analysis for the last partial week of the closing cycle.

    Window: from the most recent Monday within the cycle (or cycle_start if
    the cycle was less than a week old) to cycle_end_date.
    """
    cycle = FinanceCycle.objects.select_related("user").get(pk=cycle_id)
    cycle_end = cycle.cycle_end_date

    days_since_monday = cycle_end.weekday()  # 0=Mon, 6=Sun
    last_monday = cycle_end - timedelta(days=days_since_monday)
    week_start = max(last_monday, cycle.cycle_start_date)

    contexts = contexts_with_activity_between(cycle.user, week_start, cycle_end)
    for ctx in contexts:
        run_weekly_analysis.delay(
            cycle.user_id, ctx.pk, week_start.isoformat(), cycle_end.isoformat()
        )
    logger.info(
        "finance: dispatched %d end-of-cycle weekly analyses for cycle=%d", len(contexts), cycle_id
    )


# ─── Dirty-period aggregator ────────────────────────────────────────────────


@shared_task(name="finance.process_dirty_periods")
def process_dirty_periods():
    """Process pending dirty periods and enqueue one analysis task per period.

    Called 30 minutes after dirty marking (via cache-deduped apply_async) and
    also nightly by Celery Beat as a reconciliation sweep. Marking a row as
    processed before enqueuing is intentional: if the analysis task itself
    fails it retries independently; re-marking here would need a transaction
    and is unnecessary.
    """
    pending = (
        FinanceAnalysisDirtyPeriod.objects.filter(status=FinanceAnalysisDirtyPeriodStatus.PENDING)
        .select_related("user", "context")
        .order_by("created_at")
    )

    dispatched = 0
    for dp in pending:
        FinanceAnalysisDirtyPeriod.objects.filter(pk=dp.pk).update(
            status=FinanceAnalysisDirtyPeriodStatus.PROCESSED
        )

        if dp.kind == FinanceAnalysisKind.DAILY:
            run_daily_analysis.delay(dp.user_id, dp.context_id, dp.period_start.isoformat())
        elif dp.kind == FinanceAnalysisKind.WEEKLY:
            run_weekly_analysis.delay(
                dp.user_id,
                dp.context_id,
                dp.period_start.isoformat(),
                dp.period_end.isoformat(),
            )
        elif dp.kind == FinanceAnalysisKind.MONTHLY:
            cycle = FinanceCycle.objects.filter(
                user_id=dp.user_id,
                cycle_start_date=dp.period_start,
            ).first()
            if cycle:
                run_monthly_analysis.delay(dp.user_id, dp.context_id, cycle.pk)
            else:
                logger.warning(
                    "finance: dirty monthly period user=%d context=%d start=%s — no matching cycle",
                    dp.user_id,
                    dp.context_id,
                    dp.period_start,
                )

        dispatched += 1

    logger.info("finance: process_dirty_periods dispatched %d analyses", dispatched)


# ─── Manual retry (called from the retry API view) ──────────────────────────


@shared_task(name="finance.retry_analysis")
def retry_analysis(analysis_id: int):
    """
    User-triggered retry from the Finance page accordion.

    Re-enqueues the right subtask by looking at the analysis kind. No-op if
    the analysis is already OK so double-clicks are safe.
    """
    analysis = (
        FinanceAnalysis.objects.select_related("user", "context").filter(pk=analysis_id).first()
    )
    if not analysis:
        return
    if analysis.status == FinanceAnalysisStatus.OK:
        return

    if analysis.kind == FinanceAnalysisKind.DAILY:
        run_daily_analysis.delay(
            analysis.user_id, analysis.context_id, analysis.period_start.isoformat()
        )
    elif analysis.kind == FinanceAnalysisKind.WEEKLY:
        run_weekly_analysis.delay(
            analysis.user_id, analysis.context_id, analysis.period_start.isoformat()
        )
    elif analysis.kind == FinanceAnalysisKind.MONTHLY:
        cycle = FinanceCycle.objects.filter(
            user_id=analysis.user_id,
            cycle_start_date=analysis.period_start,
        ).first()
        if cycle:
            run_monthly_analysis.delay(analysis.user_id, analysis.context_id, cycle.pk)
