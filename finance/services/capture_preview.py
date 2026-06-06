import logging

from django.utils import timezone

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
    candidate_for_decision,
    dedupe_decision_payload,
    duplicate_capture_payload,
    possible_duplicate_warning,
)
from intelligence.models import AIInteraction

logger = logging.getLogger(__name__)


def _active_debt_options(user) -> list[dict]:
    debts = list(
        Debt.objects.filter(user=user, status=DebtStatus.ACTIVE)
        .order_by("name")
        .values("id", "name", "kind", "current_balance_kes")
    )
    for debt in debts:
        debt["current_balance_kes"] = str(debt["current_balance_kes"])
    return debts


def _duplicate_check_payload(decision: dict, candidates: list[dict]) -> dict:
    return {
        "state": decision.get("decision", "new"),
        "confidence": decision.get("confidence"),
        "rationale": decision.get("rationale"),
        "candidate": candidate_for_decision(decision, candidates),
        "candidates": candidates,
    }


def build_finance_preview_item(
    *,
    user,
    raw: str,
    claude_output: dict,
    mood_output: dict | None,
    cycle,
    job_context_slug: str,
) -> tuple[dict, int]:
    logger.debug("finance_capture_preview: claude_output=%r", claude_output)
    confidence = float(claude_output.get("confidence", 0))
    if confidence < 0.7:
        return {"error": "That capture is ambiguous. Make the note more specific."}, 422

    resolved_envelope = capture_res.resolve_envelope(
        user, cycle, str(claude_output.get("envelope_name") or "")
    )
    resolved_contact = capture_res.resolve_contact_from_output(user, claude_output, confidence)
    logger.debug(
        "finance_capture_preview: counterparty_handle=%r resolved_contact=%r",
        claude_output.get("counterparty_handle"),
        resolved_contact,
    )
    resolved_context = capture_res.resolve_context_from_output(
        claude_output, resolved_envelope, job_context_slug
    )
    trigger_kinds = capture_res.resolve_trigger_kinds(claude_output.get("trigger_kinds"))
    is_prespent = bool(claude_output.get("is_prespent", False))

    debt_action, new_debt_data, resolved_debt, warnings = capture_res.debt_info(user, claude_output)
    all_debts = _active_debt_options(user)

    if is_prespent:
        alcohol_involved = bool(claude_output.get("alcohol_involved", False))
        context_tag = capture_res.resolve_prespent_context_tag(
            claude_output.get("prespent_context_tag"), alcohol_involved
        )
        prespent_preview = {
            "amount_kes": str(claude_output.get("amount_kes")),
            "promised_to": str(resolved_contact.pk) if resolved_contact else None,
            "promised_to_label": capture_res.promised_to_label(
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
        return {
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
        }, 200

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
        "social_context": capture_res.resolve_social_context(
            user, claude_output.get("social_context")
        ),
        "income_source": capture_res.resolve_income_source(
            user, claude_output.get("income_source")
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

    duplicate = find_hard_duplicate(
        user=user,
        raw=raw,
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

    dedupe_candidates = recent_transaction_candidates(user=user, parsed_transaction=tx_preview)
    dedupe_decision, dedupe_err = call_dedupe_decision(tx_preview, dedupe_candidates)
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
        warnings.append(possible_duplicate_warning(dedupe_decision, dedupe_candidates))

    return {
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
        "duplicate_check": _duplicate_check_payload(dedupe_decision, dedupe_candidates),
    }, 200
