import logging
from decimal import Decimal

from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.models import JobContext
from finance.api.serializers import (
    PreSpentLedgerSerializer,
    TransactionCreateSerializer,
    TransactionSerializer,
)
from finance.models import (
    Debt,
    DebtStatus,
    Envelope,
    FinanceCycle,
    FinanceTriggerEvent,
    IncomeSource,
    LocationClass,
    PaymentMethod,
    PreSpentContext,
    SocialContextOption,
    TransactionDirection,
    TriggerKind,
)
from finance.services import cycle as cycle_service
from finance.services.capture import (
    call_dedupe_decision,
    default_job_context_slug,
    parse_finance_capture,
)
from finance.services.capture_dedupe import (
    extract_provider_reference,
    find_hard_duplicate,
    normalize_provider_reference,
    recent_transaction_candidates,
)
from intelligence.models import AIInteraction
from mood.api.serializers import MoodSerializer
from people.models import Contact

logger = logging.getLogger(__name__)


def _duplicate_capture_response(duplicate: dict, status: int = 409) -> Response:
    return Response(
        {
            "error": duplicate["message"],
            "duplicate_check": {
                "state": "duplicate",
                "reason": duplicate["reason"],
                "transaction": duplicate["transaction"],
            },
        },
        status=status,
    )


def _candidate_for_decision(decision: dict, candidates: list[dict]) -> dict | None:
    candidate_id = decision.get("candidate_id")
    if candidate_id is not None:
        for candidate in candidates:
            if str(candidate.get("id")) == str(candidate_id):
                return candidate
    return candidates[0] if candidates else None


def _dedupe_decision_response(
    decision: dict, candidates: list[dict], status: int = 409
) -> Response:
    candidate = _candidate_for_decision(decision, candidates)
    return Response(
        {
            "error": decision.get("rationale") or "That looks like a duplicate transaction.",
            "duplicate_check": {
                "state": decision.get("decision", "possible_duplicate"),
                "confidence": decision.get("confidence"),
                "rationale": decision.get("rationale"),
                "candidate": candidate,
                "candidates": candidates,
            },
        },
        status=status,
    )


def _possible_duplicate_warning(decision: dict, candidates: list[dict]) -> str:
    candidate = _candidate_for_decision(decision, candidates)
    if not candidate:
        return decision.get("rationale") or "Possible duplicate transaction."
    return (
        f"Possible duplicate: transaction #{candidate['id']} "
        f"for KES {candidate['amount_kes']} with {candidate.get('counterparty') or 'unknown counterparty'} "
        f"at {str(candidate.get('occurred_at') or '')[:16]}. "
        f"{decision.get('rationale') or ''}"
    ).strip()


def _normalize(text: str) -> str:
    return " ".join("".join(ch.lower() if ch.isalnum() else " " for ch in text).split())


def _resolve_envelope(user, cycle, envelope_name: str | None):
    if not cycle or not envelope_name:
        return None

    needle = _normalize(envelope_name)
    if not needle:
        return None

    envelopes = list(Envelope.objects.filter(cycle=cycle, cycle__user=user))
    for envelope in envelopes:
        if _normalize(envelope.name) == needle:
            return envelope

    for envelope in envelopes:
        haystack = _normalize(f"{envelope.name} {envelope.category}")
        if needle in haystack or haystack in needle:
            return envelope

    return None


def _resolve_income_source(user, slug: str | None) -> str:
    if not slug:
        return ""
    match = IncomeSource.objects.filter(user=user, slug=slug, is_active=True).first()
    return match.slug if match else ""


def _resolve_contact(user, counterparty: str | None):
    if not counterparty:
        return None
    from django.db.models import Q

    base_qs = Contact.objects.filter(
        Q(created_by=user) | Q(created_by__isnull=True), is_active=True
    )

    # 1. exact handle match
    handle = counterparty.lstrip("@").strip()
    if handle:
        contact = base_qs.filter(handle__iexact=handle).first()
        if contact:
            return contact

    # 2. full name match (Claude often echoes the contact's name from the hints list)
    contact = base_qs.filter(full_name__iexact=counterparty.strip()).first()
    if contact:
        return contact

    # 3. alias match
    needle = handle.lower()
    if needle:
        for c in base_qs.exclude(aliases=""):
            if needle in c.parsed_aliases():
                return c

    return None


def _promised_to_label(
    raw_promised_to: str | None, fallback_counterparty: str | None, resolved_contact
) -> str:
    if resolved_contact:
        return str(resolved_contact)

    candidate = str(raw_promised_to or fallback_counterparty or "").strip()
    if candidate.startswith("@"):
        candidate = candidate[1:].strip()
    return candidate


def _resolve_social_context(user, slug: str | None) -> str:
    if not slug:
        return ""
    match = SocialContextOption.objects.filter(user=user, slug=slug, is_active=True).first()
    return match.slug if match else ""


def _resolve_trigger_kinds(raw_trigger_kinds) -> list[str]:
    if not isinstance(raw_trigger_kinds, list):
        return []
    allowed = {choice for choice, _ in TriggerKind.choices}
    resolved: list[str] = []
    for item in raw_trigger_kinds:
        if not isinstance(item, str):
            continue
        slug = item.strip()
        if slug in allowed and slug not in resolved:
            resolved.append(slug)
    return resolved


def _resolve_prespent_context_tag(raw_value: str | None, alcohol_involved: bool) -> str:
    allowed = {choice for choice, _ in PreSpentContext.choices}
    value = (raw_value or "").strip()
    if value in allowed:
        return value
    if alcohol_involved:
        return PreSpentContext.DRUNK_PROMISE
    return PreSpentContext.SOBER_PROMISE


def _create_capture_trigger_events(user, tx, raw: str, trigger_kinds: list[str]) -> None:
    for kind in trigger_kinds:
        # These deterministic triggers are already emitted by post_save signals when applicable.
        if (
            kind == TriggerKind.SPATIAL_ALCOHOL_OUT
            and tx.alcohol_involved
            and tx.location_class == LocationClass.OUT_OF_HOME
        ):
            continue
        if (
            kind == TriggerKind.CASH_ADVANCE_TAX
            and tx.is_cash_advance
            and tx.payment_method == PaymentMethod.CREDIT_CARD
            and tx.direction == TransactionDirection.OUT
        ):
            continue

        FinanceTriggerEvent.objects.create(
            user=user,
            kind=kind,
            evidence={
                "transaction_id": tx.pk,
                "source": "capture_agent",
                "raw_capture_text": raw,
                "amount_kes": str(tx.amount_kes),
                "occurred_at": tx.occurred_at.isoformat(),
                "counterparty": tx.counterparty,
                "note": tx.note,
            },
        )


def _create_mood_from_tool_call(*, request, tx, mood_output: dict, resolved_context=None):
    if not mood_output:
        return None

    payload = {
        "captured_at": tx.occurred_at.isoformat(),
        "score": mood_output.get("score"),
        "energy": mood_output.get("energy"),
        "labels": mood_output.get("labels") or [],
        "note": str(mood_output.get("note") or ""),
        "mode": "point",
        "role": mood_output.get("role") or "spend",
        "source_kind": mood_output.get("source_kind") or "finance_capture",
        "transaction": tx.pk,
        "context": resolved_context.pk if resolved_context else None,
    }
    payload = {key: value for key, value in payload.items() if value is not None}

    serializer = MoodSerializer(data=payload, context={"request": request})
    if not serializer.is_valid():
        logger.warning(
            "finance_capture: create_mood failed validation transaction=%s errors=%s",
            tx.pk,
            serializer.errors,
        )
        return None

    return serializer.save()


def _create_prespent_from_capture(
    *,
    request_user,
    raw: str,
    claude_output: dict,
    resolved_contact,
    resolved_context,
):
    alcohol_involved = bool(claude_output.get("alcohol_involved", False))
    context_tag = _resolve_prespent_context_tag(
        claude_output.get("prespent_context_tag"), alcohol_involved
    )
    promised_at = claude_output.get("occurred_at") or timezone.now().isoformat()
    promised_to_raw = claude_output.get("promised_to")
    promised_to_label = _promised_to_label(
        promised_to_raw, claude_output.get("counterparty"), resolved_contact
    )

    payload = {
        "promised_to_label": promised_to_label,
        "context": str(resolved_context.pk) if resolved_context else None,
        "amount_kes": str(claude_output.get("amount_kes")),
        "promised_at": promised_at,
        "due_on": claude_output.get("due_on") or None,
        "context_tag": context_tag,
        "alcohol_involved": alcohol_involved,
        "note": str(claude_output.get("note") or raw),
    }
    if resolved_contact:
        payload["promised_to"] = str(resolved_contact.pk)

    serializer = PreSpentLedgerSerializer(data=payload)
    if not serializer.is_valid():
        AIInteraction.objects.create(
            user=request_user,
            raw_input=raw,
            context=resolved_context,
            claude_output=claude_output,
            outcome=AIInteraction.Outcome.ERROR,
            error_detail={
                "exception": "ValidationError",
                "message": "Finance prespent payload failed serializer validation.",
                "errors": serializer.errors,
            },
        )
        return Response(
            {
                "error": "Claude returned an invalid pre-spent promise.",
                "debug": {"errors": serializer.errors},
            },
            status=422,
        )

    prespent = serializer.save(user=request_user)
    trigger_kinds = _resolve_trigger_kinds(claude_output.get("trigger_kinds"))

    AIInteraction.objects.create(
        user=request_user,
        raw_input=raw,
        context=resolved_context,
        claude_output=claude_output,
        confirmed_payload={
            **payload,
            "is_prespent": True,
            "trigger_kinds": trigger_kinds,
        },
        outcome=AIInteraction.Outcome.CONFIRMED,
    )

    return Response(
        {
            "capture_type": "prespent",
            "prespent": PreSpentLedgerSerializer(prespent).data,
        },
        status=201,
    )


class TransactionCaptureView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Finance"],
        summary="Capture a finance transaction with Claude",
        description="Receives raw finance capture text, calls Claude with the finance capture tool, validates the returned payload, saves the transaction, and returns the saved row.",
    )
    def post(self, request):
        data = request.data
        raw = str(data.get("raw", "")).strip()

        # Context priority: explicit frontend pick > user's saved default > 'personal'
        job_context_slug = default_job_context_slug(
            request.user, str(data.get("job_context", "")).strip()
        )

        cycle_id = data.get("cycle_id")

        if not raw:
            return Response({"error": "raw text is required"}, status=400)

        cycle = None
        if cycle_id:
            cycle = FinanceCycle.objects.filter(pk=cycle_id, user=request.user).first()
        if not cycle:
            cycle = cycle_service.current_cycle(request.user)
        if not cycle:
            cycle = cycle_service.open_cycle(request.user)

        duplicate = find_hard_duplicate(user=request.user, raw=raw)
        if duplicate:
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw,
                context=JobContext.objects.filter(slug=job_context_slug).first(),
                claude_output={},
                outcome=AIInteraction.Outcome.ERROR,
                error_detail={"exception": "DuplicateCapture", **duplicate},
            )
            return _duplicate_capture_response(duplicate)

        parse_result = parse_finance_capture(
            user=request.user,
            raw=raw,
            job_context_slug=job_context_slug,
            cycle=cycle,
            source="web",
        )
        if parse_result.error:
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw,
                context=JobContext.objects.filter(slug=job_context_slug).first(),
                claude_output={"blocks": parse_result.raw_content}
                if parse_result.raw_content
                else {},
                outcome=AIInteraction.Outcome.ERROR,
                error_detail=parse_result.error_detail,
            )
            return Response({"error": parse_result.error}, status=parse_result.status_code)

        tool_calls = parse_result.transaction_calls
        mood_tool_calls = parse_result.mood_calls
        claude_output = tool_calls[0]
        confidence = float(claude_output.get("confidence", 0))
        if confidence < 0.7:
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw,
                context=JobContext.objects.filter(slug=job_context_slug).first(),
                claude_output=claude_output,
                outcome=AIInteraction.Outcome.ERROR,
                error_detail={
                    "exception": "LowConfidence",
                    "message": "Claude was not confident enough to auto-capture this transaction.",
                    "confidence": confidence,
                },
            )
            return Response(
                {
                    "error": "That capture is ambiguous. Use the manual form or make the note more specific."
                },
                status=422,
            )

        resolved_envelope = _resolve_envelope(
            request.user, cycle, str(claude_output.get("envelope_name") or "")
        )
        resolved_contact = _resolve_contact_from_output(request.user, claude_output, confidence)

        # Context priority: Claude explicit > commitment context > user default
        claude_context_slug = claude_output.get("context_slug", "").strip()
        if claude_context_slug:
            resolved_context = JobContext.objects.filter(slug=claude_context_slug).first()
        elif resolved_envelope and resolved_envelope.commitment_id:
            env_with_commitment = (
                Envelope.objects.select_related("commitment__context")
                .filter(pk=resolved_envelope.pk)
                .first()
            )
            commitment_ctx = (
                env_with_commitment.commitment.context
                if env_with_commitment and env_with_commitment.commitment
                else None
            )
            resolved_context = (
                commitment_ctx or JobContext.objects.filter(slug=job_context_slug).first()
            )
        else:
            resolved_context = JobContext.objects.filter(slug=job_context_slug).first()

        provider_reference = normalize_provider_reference(
            claude_output.get("provider_reference")
        ) or extract_provider_reference(raw)
        payload = {
            "direction": claude_output.get("direction", "out"),
            "status": claude_output.get("status", "paid"),
            "amount_kes": str(claude_output.get("amount_kes")),
            "occurred_at": claude_output.get("occurred_at")
            or request.data.get("occurred_at")
            or timezone.now().isoformat(),
            "payment_method": claude_output.get("payment_method", "unknown"),
            "counterparty": resolved_contact.full_name
            if resolved_contact
            else str(claude_output.get("counterparty") or ""),
            "note": str(claude_output.get("note") or raw),
            "location_class": claude_output.get("location_class", "unknown"),
            "alcohol_involved": bool(claude_output.get("alcohol_involved", False)),
            "social_context": _resolve_social_context(
                request.user, claude_output.get("social_context")
            ),
            "income_source": _resolve_income_source(
                request.user, claude_output.get("income_source")
            ),
        }
        if provider_reference:
            payload["provider_reference"] = provider_reference
        trigger_kinds = _resolve_trigger_kinds(claude_output.get("trigger_kinds"))
        is_prespent = bool(claude_output.get("is_prespent", False))
        if resolved_context:
            payload["context"] = resolved_context.pk
        if resolved_envelope and payload["direction"] == "out":
            payload["envelope"] = resolved_envelope.pk
        if resolved_contact:
            payload["counterparty_contact"] = str(resolved_contact.pk)

        debt_id = claude_output.get("debt_id")
        resolved_debt = None
        if debt_id:
            resolved_debt = Debt.objects.filter(
                pk=debt_id, user=request.user, status=DebtStatus.ACTIVE
            ).first()
        if resolved_debt:
            payload["debt"] = resolved_debt.pk

        if is_prespent:
            return _create_prespent_from_capture(
                request_user=request.user,
                raw=raw,
                claude_output=claude_output,
                resolved_contact=resolved_contact,
                resolved_context=resolved_context,
            )

        duplicate = find_hard_duplicate(
            user=request.user,
            raw=raw,
            provider_reference=provider_reference,
        )
        if duplicate:
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw,
                context=resolved_context,
                claude_output=claude_output,
                outcome=AIInteraction.Outcome.ERROR,
                error_detail={"exception": "DuplicateCapture", **duplicate},
            )
            return _duplicate_capture_response(duplicate)

        dedupe_candidates = recent_transaction_candidates(
            user=request.user, parsed_transaction=payload
        )
        dedupe_decision, dedupe_err = call_dedupe_decision(payload, dedupe_candidates)
        if dedupe_err:
            return Response(
                {
                    "error": "Could not check for duplicate transactions.",
                    "debug": {"message": dedupe_err},
                },
                status=502,
            )
        if dedupe_decision.get("decision") in ("duplicate", "possible_duplicate"):
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw,
                context=resolved_context,
                claude_output={
                    "create_transaction": claude_output,
                    "dedupe_decision": dedupe_decision,
                },
                outcome=AIInteraction.Outcome.ERROR,
                error_detail={
                    "exception": "DuplicateCapture",
                    "dedupe_decision": dedupe_decision,
                    "candidates": dedupe_candidates,
                },
            )
            return _dedupe_decision_response(dedupe_decision, dedupe_candidates)

        serializer = TransactionCreateSerializer(data=payload)
        if not serializer.is_valid():
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw,
                context=resolved_context,
                claude_output=claude_output,
                outcome=AIInteraction.Outcome.ERROR,
                error_detail={
                    "exception": "ValidationError",
                    "message": "Finance transaction payload failed serializer validation.",
                    "errors": serializer.errors,
                },
            )
            return Response(
                {
                    "error": "Claude returned an invalid finance transaction.",
                    "debug": {"errors": serializer.errors},
                },
                status=422,
            )

        tx = serializer.save(
            cycle=cycle,
            source="capture",
            confidence=confidence,
            raw_capture_text=raw,
            is_reviewed=False,
        )
        _create_capture_trigger_events(request.user, tx, raw, trigger_kinds)
        created_mood = None
        if mood_tool_calls:
            created_mood = _create_mood_from_tool_call(
                request=request,
                tx=tx,
                mood_output=mood_tool_calls[0],
                resolved_context=resolved_context,
            )

        AIInteraction.objects.create(
            user=request.user,
            raw_input=raw,
            context=resolved_context,
            claude_output={
                "create_transaction": claude_output,
                "create_mood": mood_tool_calls[0] if mood_tool_calls else None,
            },
            confirmed_payload={
                **payload,
                "trigger_kinds": trigger_kinds,
                "mood_id": created_mood.pk if created_mood else None,
                "dedupe_decision": dedupe_decision,
            },
            outcome=AIInteraction.Outcome.CONFIRMED,
        )

        return Response(
            {
                "capture_type": "transaction",
                "transaction": TransactionSerializer(tx).data,
            },
            status=201,
        )


# ─── Preview / Confirm (two-phase capture for the web UI) ─────────────────────


def _resolve_contact_from_output(user, claude_output: dict, confidence: float):
    """
    Resolve Claude's output to a Contact record.

    Priority:
    1. counterparty_handle field (Claude already enforces >=95% confidence internally)
    2. Fallback: free-text counterparty / promised_to field via _resolve_contact
    """
    handle = str(claude_output.get("counterparty_handle") or "").strip()
    if handle:
        contact = _resolve_contact(user, handle)
        if contact:
            return contact
    promissory = claude_output.get("promised_to") or claude_output.get("counterparty")
    return _resolve_contact(user, promissory)


def _resolve_context_from_output(claude_output, resolved_envelope, job_context_slug):
    claude_context_slug = claude_output.get("context_slug", "").strip()
    if claude_context_slug:
        return JobContext.objects.filter(slug=claude_context_slug).first()
    if resolved_envelope and resolved_envelope.commitment_id:
        env = (
            Envelope.objects.select_related("commitment__context")
            .filter(pk=resolved_envelope.pk)
            .first()
        )
        ctx = env.commitment.context if env and env.commitment else None
        return ctx or JobContext.objects.filter(slug=job_context_slug).first()
    return JobContext.objects.filter(slug=job_context_slug).first()


def _debt_info(user, claude_output):
    """Returns (debt_action, new_debt_data, resolved_debt, warnings)."""
    debt_action = None
    new_debt_data = None
    resolved_debt = None
    warnings = []

    new_debt_raw = claude_output.get("new_debt")
    debt_id = claude_output.get("debt_id")

    if new_debt_raw and isinstance(new_debt_raw, dict):
        debt_action = "new_debt"
        new_debt_data = {
            "name": str(new_debt_raw.get("name", "")),
            "kind": str(new_debt_raw.get("kind", "mobile")),
            "amount_kes": str(claude_output.get("amount_kes", "0")),
        }
    elif debt_id:
        debt_action = "repayment"
        obj = Debt.objects.filter(pk=debt_id, user=user, status=DebtStatus.ACTIVE).first()
        if obj:
            resolved_debt = {
                "id": obj.pk,
                "name": obj.name,
                "kind": obj.kind,
                "current_balance_kes": str(obj.current_balance_kes),
            }
        else:
            warnings.append(
                "Could not find that debt. Select from the list or confirm without linking."
            )

    return debt_action, new_debt_data, resolved_debt, warnings


class TransactionCapturePreviewView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["Finance"], summary="Preview a finance capture without saving")
    def post(self, request):
        data = request.data
        raw = str(data.get("raw", "")).strip()
        if not raw:
            return Response({"error": "raw text is required"}, status=400)

        job_context_slug = default_job_context_slug(
            request.user, str(data.get("job_context", "")).strip()
        )

        cycle = None
        cycle_id = data.get("cycle_id")
        if cycle_id:
            cycle = FinanceCycle.objects.filter(pk=cycle_id, user=request.user).first()
        if not cycle:
            cycle = cycle_service.current_cycle(request.user)
        if not cycle:
            cycle = cycle_service.open_cycle(request.user)

        duplicate = find_hard_duplicate(user=request.user, raw=raw)
        if duplicate:
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw,
                context=JobContext.objects.filter(slug=job_context_slug).first(),
                claude_output={},
                outcome=AIInteraction.Outcome.ERROR,
                error_detail={"exception": "DuplicateCapture", **duplicate},
            )
            return _duplicate_capture_response(duplicate)

        parse_result = parse_finance_capture(
            user=request.user,
            raw=raw,
            job_context_slug=job_context_slug,
            cycle=cycle,
            source="web",
        )
        if parse_result.error:
            return Response({"error": parse_result.error}, status=422)

        claude_output = parse_result.transaction_calls[0]
        mood_output = parse_result.mood_calls[0] if parse_result.mood_calls else None
        logger.debug("finance_capture_preview: claude_output=%r", claude_output)
        confidence = float(claude_output.get("confidence", 0))
        if confidence < 0.7:
            return Response(
                {"error": "That capture is ambiguous. Make the note more specific."}, status=422
            )

        resolved_envelope = _resolve_envelope(
            request.user, cycle, str(claude_output.get("envelope_name") or "")
        )
        resolved_contact = _resolve_contact_from_output(request.user, claude_output, confidence)
        logger.debug(
            "finance_capture_preview: counterparty_handle=%r resolved_contact=%r",
            claude_output.get("counterparty_handle"),
            resolved_contact,
        )
        resolved_context = _resolve_context_from_output(
            claude_output, resolved_envelope, job_context_slug
        )
        trigger_kinds = _resolve_trigger_kinds(claude_output.get("trigger_kinds"))
        is_prespent = bool(claude_output.get("is_prespent", False))

        debt_action, new_debt_data, resolved_debt, warnings = _debt_info(
            request.user, claude_output
        )

        all_debts = list(
            Debt.objects.filter(user=request.user, status=DebtStatus.ACTIVE)
            .order_by("name")
            .values("id", "name", "kind", "current_balance_kes")
        )
        for d in all_debts:
            d["current_balance_kes"] = str(d["current_balance_kes"])

        if is_prespent:
            alcohol_involved = bool(claude_output.get("alcohol_involved", False))
            context_tag = _resolve_prespent_context_tag(
                claude_output.get("prespent_context_tag"), alcohol_involved
            )
            prespent_preview = {
                "amount_kes": str(claude_output.get("amount_kes")),
                "promised_to": str(resolved_contact.pk) if resolved_contact else None,
                "promised_to_label": _promised_to_label(
                    claude_output.get("promised_to"),
                    claude_output.get("counterparty"),
                    resolved_contact,
                ),
                "context": resolved_context.pk if resolved_context else None,
                "context_slug": resolved_context.slug if resolved_context else job_context_slug,
                "promised_at": claude_output.get("occurred_at") or timezone.now().isoformat(),
                "due_on": claude_output.get("due_on") or None,
                "context_tag": context_tag,
                "alcohol_involved": alcohol_involved,
                "note": str(claude_output.get("note") or raw),
            }
            return Response(
                {
                    "raw": raw,
                    "is_prespent": True,
                    "confidence": confidence,
                    "trigger_kinds": trigger_kinds,
                    "transaction": None,
                    "mood": None,
                    "prespent": prespent_preview,
                    "debt_action": None,
                    "new_debt": None,
                    "resolved_debt": None,
                    "all_debts": all_debts,
                    "warnings": warnings,
                }
            )

        tx_preview = {
            "amount_kes": str(claude_output.get("amount_kes")),
            "direction": claude_output.get("direction", "out"),
            "occurred_at": claude_output.get("occurred_at") or timezone.now().isoformat(),
            "note": str(claude_output.get("note") or raw),
            "counterparty": resolved_contact.full_name
            if resolved_contact
            else str(claude_output.get("counterparty") or ""),
            "counterparty_contact": str(resolved_contact.pk) if resolved_contact else None,
            "payment_method": claude_output.get("payment_method", "unknown"),
            "status": claude_output.get("status", "paid"),
            "location_class": claude_output.get("location_class", "unknown"),
            "alcohol_involved": bool(claude_output.get("alcohol_involved", False)),
            "social_context": _resolve_social_context(
                request.user, claude_output.get("social_context")
            ),
            "income_source": _resolve_income_source(
                request.user, claude_output.get("income_source")
            ),
            "context": resolved_context.pk if resolved_context else None,
            "context_slug": resolved_context.slug if resolved_context else job_context_slug,
            "envelope": resolved_envelope.pk if resolved_envelope else None,
            "envelope_name": resolved_envelope.name if resolved_envelope else None,
        }
        if resolved_debt:
            tx_preview["debt"] = resolved_debt["id"]
        provider_reference = normalize_provider_reference(
            claude_output.get("provider_reference")
        ) or extract_provider_reference(raw)
        if provider_reference:
            tx_preview["provider_reference"] = provider_reference

        dedupe_candidates = recent_transaction_candidates(
            user=request.user, parsed_transaction=tx_preview
        )
        dedupe_decision, dedupe_err = call_dedupe_decision(tx_preview, dedupe_candidates)
        if dedupe_err:
            return Response(
                {
                    "error": "Could not check for duplicate transactions.",
                    "debug": {"message": dedupe_err},
                },
                status=502,
            )

        if dedupe_decision.get("decision") == "duplicate":
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw,
                context=resolved_context,
                claude_output={
                    "create_transaction": claude_output,
                    "dedupe_decision": dedupe_decision,
                },
                outcome=AIInteraction.Outcome.ERROR,
                error_detail={
                    "exception": "DuplicateCapture",
                    "dedupe_decision": dedupe_decision,
                    "candidates": dedupe_candidates,
                },
            )
            return _dedupe_decision_response(dedupe_decision, dedupe_candidates)

        if dedupe_decision.get("decision") == "possible_duplicate":
            warnings.append(_possible_duplicate_warning(dedupe_decision, dedupe_candidates))

        return Response(
            {
                "raw": raw,
                "is_prespent": False,
                "confidence": confidence,
                "trigger_kinds": trigger_kinds,
                "transaction": tx_preview,
                "mood": mood_output,
                "prespent": None,
                "debt_action": debt_action,
                "new_debt": new_debt_data,
                "resolved_debt": resolved_debt,
                "all_debts": all_debts,
                "warnings": warnings,
                "duplicate_check": {
                    "state": dedupe_decision.get("decision", "new"),
                    "confidence": dedupe_decision.get("confidence"),
                    "rationale": dedupe_decision.get("rationale"),
                    "candidate": _candidate_for_decision(dedupe_decision, dedupe_candidates),
                    "candidates": dedupe_candidates,
                },
            }
        )


class TransactionCaptureConfirmView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["Finance"], summary="Save a previewed finance capture after user review")
    def post(self, request):
        data = request.data
        raw = str(data.get("raw", "")).strip()
        is_prespent = bool(data.get("is_prespent", False))
        confidence = float(data.get("confidence", 1.0))
        trigger_kinds = list(data.get("trigger_kinds", []))

        cycle = cycle_service.current_cycle(request.user)
        if not cycle:
            cycle = cycle_service.open_cycle(request.user)

        resolved_context = None

        if is_prespent:
            prespent_payload = dict(data.get("prespent", {}))
            context_pk = prespent_payload.get("context")
            if context_pk:
                resolved_context = JobContext.objects.filter(pk=context_pk).first()
            serializer = PreSpentLedgerSerializer(data=prespent_payload)
            if not serializer.is_valid():
                return Response(
                    {"error": "Invalid promise data.", "debug": serializer.errors}, status=422
                )
            prespent = serializer.save(user=request.user)
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw,
                context=resolved_context,
                claude_output={},
                confirmed_payload={
                    **prespent_payload,
                    "is_prespent": True,
                    "trigger_kinds": trigger_kinds,
                },
                outcome=AIInteraction.Outcome.CONFIRMED,
            )
            return Response(
                {"capture_type": "prespent", "prespent": PreSpentLedgerSerializer(prespent).data},
                status=201,
            )

        tx_payload = dict(data.get("transaction", {}))
        context_pk = tx_payload.get("context")
        if context_pk:
            resolved_context = JobContext.objects.filter(pk=context_pk).first()

        # Strip display-only fields the UI may have included
        for key in ("context_slug", "envelope_name"):
            tx_payload.pop(key, None)

        provider_reference = normalize_provider_reference(
            tx_payload.get("provider_reference")
        ) or extract_provider_reference(raw)
        duplicate = find_hard_duplicate(
            user=request.user,
            raw=raw,
            provider_reference=provider_reference,
        )
        if duplicate:
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw,
                context=resolved_context,
                claude_output={},
                outcome=AIInteraction.Outcome.ERROR,
                error_detail={"exception": "DuplicateCapture", **duplicate},
            )
            return _duplicate_capture_response(duplicate)
        if provider_reference:
            tx_payload["provider_reference"] = provider_reference

        serializer = TransactionCreateSerializer(data=tx_payload)
        if not serializer.is_valid():
            return Response(
                {"error": "Invalid transaction data.", "debug": serializer.errors}, status=422
            )

        tx = serializer.save(
            cycle=cycle,
            source="capture",
            confidence=confidence,
            raw_capture_text=raw,
            is_reviewed=False,
        )
        _create_capture_trigger_events(request.user, tx, raw, trigger_kinds)
        mood_output = data.get("mood")
        created_mood = None
        if isinstance(mood_output, dict):
            created_mood = _create_mood_from_tool_call(
                request=request,
                tx=tx,
                mood_output=mood_output,
                resolved_context=resolved_context,
            )

        create_debt = data.get("create_debt")
        if create_debt and isinstance(create_debt, dict):
            amount = Decimal(str(tx_payload.get("amount_kes", "0")))
            Debt.objects.create(
                user=request.user,
                name=str(create_debt.get("name", "Loan")),
                kind=str(create_debt.get("kind", "mobile")),
                principal_kes=amount,
                current_balance_kes=amount,
            )

        AIInteraction.objects.create(
            user=request.user,
            raw_input=raw,
            context=resolved_context,
            claude_output={"create_mood": mood_output if isinstance(mood_output, dict) else None},
            confirmed_payload={
                **tx_payload,
                "trigger_kinds": trigger_kinds,
                "mood_id": created_mood.pk if created_mood else None,
            },
            outcome=AIInteraction.Outcome.CONFIRMED,
        )
        return Response(
            {"capture_type": "transaction", "transaction": TransactionSerializer(tx).data},
            status=201,
        )
