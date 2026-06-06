import logging
from decimal import Decimal

from django.utils import timezone

from core.models import JobContext
from finance.api.serializers import (
    PreSpentLedgerSerializer,
    TransactionCreateSerializer,
    TransactionSerializer,
)
from finance.models import Debt, DebtStatus
from finance.services import capture_resolution as capture_res
from finance.services.capture_dedupe import (
    call_dedupe_decision,
    extract_provider_reference,
    find_hard_duplicate,
    normalize_provider_reference,
    recent_transaction_candidates,
)
from finance.services.capture_payloads import (
    dedupe_decision_payload,
    duplicate_capture_payload,
)
from intelligence.models import AIInteraction
from mood.api.serializers import MoodSerializer

logger = logging.getLogger(__name__)


def _with_spoken_response(payload: dict, *, source: str, phrase: str) -> dict:
    if source != "voice":
        return payload
    return {**payload, "spoken_response": phrase}


def _transaction_spoken_response(tx) -> str:
    amount = f"KES {tx.amount_kes}".rstrip("0").rstrip(".")
    if tx.direction == "in":
        return f"Received {amount}."
    direction = "spend"
    counterparty = f" with {tx.counterparty}" if tx.counterparty else ""
    return f"Saved {amount} {direction}{counterparty}."


def _prespent_spoken_response(prespent) -> str:
    amount = f"KES {prespent.amount_kes}".rstrip("0").rstrip(".")
    return f"Saved that {amount} promise."


def create_mood_from_tool_call(*, request, tx, mood_output: dict, resolved_context=None):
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


def create_prespent_from_capture(
    *,
    request_user,
    raw: str,
    claude_output: dict,
    resolved_contact,
    resolved_context,
    source: str = "web",
) -> tuple[dict, int]:
    alcohol_involved = bool(claude_output.get("alcohol_involved", False))
    context_tag = capture_res.resolve_prespent_context_tag(
        claude_output.get("prespent_context_tag"), alcohol_involved
    )
    promised_at = claude_output.get("occurred_at") or timezone.now().isoformat()
    promised_to_raw = claude_output.get("promised_to")
    promised_to_label = capture_res.promised_to_label(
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
        return {
            "error": "Claude returned an invalid pre-spent promise.",
            "debug": {"errors": serializer.errors},
        }, 422

    prespent = serializer.save(user=request_user)
    trigger_kinds = capture_res.resolve_trigger_kinds(claude_output.get("trigger_kinds"))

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

    return _with_spoken_response(
        {
            "capture_type": "prespent",
            "prespent": PreSpentLedgerSerializer(prespent).data,
        },
        source=source,
        phrase=_prespent_spoken_response(prespent),
    ), 201


def save_finance_tool_output(
    *,
    request,
    raw: str,
    claude_output: dict,
    mood_tool_calls: list[dict],
    cycle,
    job_context_slug: str,
    source: str,
    raw_capture_text: str | None = None,
) -> tuple[dict, int]:
    user = request.user
    stored_raw = raw_capture_text or raw
    confidence = float(claude_output.get("confidence", 0))
    if confidence < 0.7:
        AIInteraction.objects.create(
            user=user,
            raw_input=raw,
            context=capture_res.resolve_context_from_output(
                {"context_slug": job_context_slug}, None, job_context_slug
            ),
            claude_output=claude_output,
            outcome=AIInteraction.Outcome.ERROR,
            error_detail={
                "exception": "LowConfidence",
                "message": "Claude was not confident enough to auto-capture this transaction.",
                "confidence": confidence,
            },
        )
        return {
            "error": "That capture is ambiguous. Use the manual form or make the note more specific."
        }, 422

    resolved_envelope = capture_res.resolve_envelope(
        user, cycle, str(claude_output.get("envelope_name") or "")
    )
    resolved_contact = capture_res.resolve_contact_from_output(user, claude_output, confidence)
    resolved_context = capture_res.resolve_context_from_output(
        claude_output, resolved_envelope, job_context_slug
    )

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
        "social_context": capture_res.resolve_social_context(
            user, claude_output.get("social_context")
        ),
        "income_source": capture_res.resolve_income_source(
            user, claude_output.get("income_source")
        ),
    }
    if provider_reference:
        payload["provider_reference"] = provider_reference
    trigger_kinds = capture_res.resolve_trigger_kinds(claude_output.get("trigger_kinds"))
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
        resolved_debt = Debt.objects.filter(pk=debt_id, user=user, status=DebtStatus.ACTIVE).first()
    if resolved_debt:
        payload["debt"] = resolved_debt.pk

    if is_prespent:
        return create_prespent_from_capture(
            request_user=user,
            raw=raw,
            claude_output=claude_output,
            resolved_contact=resolved_contact,
            resolved_context=resolved_context,
            source=source,
        )

    duplicate = find_hard_duplicate(
        user=user,
        raw=stored_raw,
        provider_reference=provider_reference,
    )
    if duplicate:
        AIInteraction.objects.create(
            user=user,
            raw_input=raw,
            context=resolved_context,
            claude_output=claude_output,
            outcome=AIInteraction.Outcome.ERROR,
            error_detail={"exception": "DuplicateCapture", **duplicate},
        )
        return duplicate_capture_payload(duplicate), 409

    dedupe_candidates = recent_transaction_candidates(user=user, parsed_transaction=payload)
    dedupe_decision, dedupe_err = call_dedupe_decision(payload, dedupe_candidates)
    if dedupe_err:
        return {
            "error": "Could not check for duplicate transactions.",
            "debug": {"message": dedupe_err},
        }, 502
    if dedupe_decision.get("decision") == "duplicate":
        AIInteraction.objects.create(
            user=user,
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
        return dedupe_decision_payload(dedupe_decision, dedupe_candidates), 409

    if dedupe_decision.get("decision") == "possible_duplicate":
        AIInteraction.objects.create(
            user=user,
            raw_input=raw,
            context=resolved_context,
            claude_output={
                "create_transaction": claude_output,
                "dedupe_decision": dedupe_decision,
            },
            outcome=AIInteraction.Outcome.ERROR,
            error_detail={
                "exception": "PossibleDuplicateCapture",
                "dedupe_decision": dedupe_decision,
                "candidates": dedupe_candidates,
            },
        )
        response_payload = dedupe_decision_payload(dedupe_decision, dedupe_candidates)
        response_payload["review_required"] = True
        response_payload["review_reason"] = "possible_duplicate"
        response_payload["raw"] = raw
        response_payload["is_prespent"] = False
        response_payload["confidence"] = confidence
        response_payload["trigger_kinds"] = trigger_kinds
        response_payload["proposed_transaction"] = payload
        response_payload["error"] = (
            dedupe_decision.get("rationale")
            or "That may duplicate a recent transaction. Review it before saving."
        )
        return response_payload, 409

    serializer = TransactionCreateSerializer(data=payload)
    if not serializer.is_valid():
        AIInteraction.objects.create(
            user=user,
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
        return {
            "error": "Claude returned an invalid finance transaction.",
            "debug": {"errors": serializer.errors},
            "raw": raw,
            "is_prespent": False,
            "confidence": confidence,
            "trigger_kinds": trigger_kinds,
            "proposed_transaction": payload,
        }, 422

    tx = serializer.save(
        cycle=cycle,
        source="capture",
        confidence=confidence,
        raw_capture_text=stored_raw,
        is_reviewed=False,
    )
    capture_res.create_capture_trigger_events(user, tx, raw, trigger_kinds)
    created_mood = None
    if mood_tool_calls:
        created_mood = create_mood_from_tool_call(
            request=request,
            tx=tx,
            mood_output=mood_tool_calls[0],
            resolved_context=resolved_context,
        )

    AIInteraction.objects.create(
        user=user,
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

    return _with_spoken_response(
        {
            "capture_type": "transaction",
            "transaction": TransactionSerializer(tx).data,
        },
        source=source,
        phrase=_transaction_spoken_response(tx),
    ), 201


def save_confirmed_finance_capture(*, request, data: dict, cycle) -> tuple[dict, int]:
    raw = str(data.get("raw", "")).strip()
    is_prespent = bool(data.get("is_prespent", False))
    confidence = float(data.get("confidence", 1.0))
    trigger_kinds = list(data.get("trigger_kinds", []))

    resolved_context = None

    if is_prespent:
        prespent_payload = dict(data.get("prespent", {}))
        context_pk = prespent_payload.get("context")
        if context_pk:
            resolved_context = JobContext.objects.filter(pk=context_pk).first()
        serializer = PreSpentLedgerSerializer(data=prespent_payload)
        if not serializer.is_valid():
            return {"error": "Invalid promise data.", "debug": serializer.errors}, 422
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
        return {
            "capture_type": "prespent",
            "prespent": PreSpentLedgerSerializer(prespent).data,
        }, 201

    tx_payload = dict(data.get("transaction", {}))
    context_pk = tx_payload.get("context")
    if context_pk:
        resolved_context = JobContext.objects.filter(pk=context_pk).first()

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
        return duplicate_capture_payload(duplicate), 409
    if provider_reference:
        tx_payload["provider_reference"] = provider_reference

    serializer = TransactionCreateSerializer(data=tx_payload)
    if not serializer.is_valid():
        return {"error": "Invalid transaction data.", "debug": serializer.errors}, 422

    tx = serializer.save(
        cycle=cycle,
        source="capture",
        confidence=confidence,
        raw_capture_text=raw,
        is_reviewed=False,
    )
    capture_res.create_capture_trigger_events(request.user, tx, raw, trigger_kinds)
    mood_output = data.get("mood")
    created_mood = None
    if isinstance(mood_output, dict):
        created_mood = create_mood_from_tool_call(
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
    return {
        "capture_type": "transaction",
        "transaction": TransactionSerializer(tx).data,
    }, 201
