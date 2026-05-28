import json
import logging
import re
from datetime import date
from decimal import Decimal

import anthropic
from decouple import config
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
    FinancePinConfig,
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
from finance.services.capture_dedupe import (
    extract_provider_reference,
    find_hard_duplicate,
    normalize_provider_reference,
    recent_transaction_candidates,
)
from intelligence.models import AIInteraction
from intelligence.tools import FINANCE_CAPTURE_TOOLS
from mood.api.serializers import MoodSerializer
from people.models import Contact

logger = logging.getLogger(__name__)


FINANCE_DEDUPE_DECISION_TOOL = {
    "name": "classify_finance_duplicate",
    "description": "Decide whether a parsed finance capture duplicates one of the recent candidate transactions.",
    "input_schema": {
        "type": "object",
        "properties": {
            "decision": {
                "type": "string",
                "enum": ["duplicate", "possible_duplicate", "new"],
                "description": (
                    "Use duplicate only when this is the same real-world transaction. "
                    "Use possible_duplicate when amount/date/counterparty are close but not certain. "
                    "Use new when it is a separate transaction."
                ),
            },
            "candidate_id": {
                "type": "integer",
                "description": "The matching candidate id when decision is duplicate or possible_duplicate. Omit for new.",
            },
            "confidence": {
                "type": "number",
                "minimum": 0,
                "maximum": 1,
                "description": "Confidence in this duplicate decision.",
            },
            "rationale": {
                "type": "string",
                "description": "One concise sentence explaining the decision.",
            },
        },
        "required": ["decision", "confidence", "rationale"],
    },
}


def _friendly_anthropic_error(exc: Exception) -> str:
    """Map Anthropic SDK exceptions to a short user-facing message.

    Hides request bodies, JSON, and request ids from the UI. Logs the raw
    exception so debugging is still possible from server logs.
    """
    logger.warning("anthropic_error: %s: %s", exc.__class__.__name__, exc)

    if isinstance(exc, anthropic.AuthenticationError):
        return "AI service is not configured. Check the API key."
    if isinstance(exc, anthropic.RateLimitError):
        return "AI rate limit reached. Try again in a moment."
    if isinstance(exc, anthropic.APIConnectionError):
        return "Could not reach the AI service. Check the network."

    if isinstance(exc, anthropic.BadRequestError):
        body = getattr(exc, "body", None) or {}
        inner = body.get("error", {}) if isinstance(body, dict) else {}
        message = (inner.get("message") or "").lower()
        if "credit balance" in message or "billing" in message or "purchase credits" in message:
            return "AI service is out of credits. Top up the Anthropic account to keep capturing."
        if "context" in message and "token" in message:
            return "That capture is too long for the AI. Trim it and try again."
        return "AI service rejected the request. Try rephrasing the capture."

    if isinstance(exc, anthropic.APIStatusError):
        status = getattr(exc, "status_code", None)
        if status and 500 <= status < 600:
            return "AI service is unavailable. Try again in a moment."
        return "AI service returned an error. Try again."

    return "Could not reach the AI service."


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


# The above code is defining a dictionary named `TRIGGER_GUIDANCE` in Python. This dictionary maps
# `TriggerKind` enum values to corresponding guidance messages as strings. Each enum value is
# associated with a specific guidance message that explains when to use that trigger in a note.
# SPATIAL_ALCOHOL_OUT# The above code is defining a dictionary named `TRIGGER_GUIDANCE` in Python. This dictionary maps
# `TriggerKind` enum values to corresponding guidance messages as strings. Each enum value is
# associated with a specific guidance message that explains when to use that trigger in a certain
# context. This code is providing helpful explanations for each trigger kind to assist users in
# understanding when to apply each trigger.
TRIGGER_GUIDANCE = {
    TriggerKind.SPATIAL_ALCOHOL_OUT: (
        "Use when the note clearly combines alcohol with being away from home: "
        "bar, club, drinks out, beer in town, pub ETC"
    ),
    TriggerKind.DUAL_PRESSURE: (
        "Use only when the note itself explicitly signals pressure from both jobs or contexts at once."
    ),
    TriggerKind.TELESCOPING_ENVELOPE: (
        "Use only when the note itself explicitly says an envelope is burning too fast or about to run out."
    ),
    TriggerKind.PHANTOM_DEBT_SETTLE: (
        "Use only when the note itself explicitly references an old debt or promise that now needs settling soon."
    ),
    TriggerKind.PAYCHECK_DAY_MINUS_ONE: (
        "Use only when the note explicitly mentions tomorrow is payday, day-before-payday pressure, or being on the last day before salary."
    ),
    TriggerKind.ARSENAL_FIXTURE: (
        "Use when the note clearly references watching the Arsenal match, the game, kickoff, matchday, or a football watch plan tied to spending."
    ),
    TriggerKind.CASH_ADVANCE_TAX: (
        "Use when the note clearly describes a credit-card cash advance or a card-funded cash withdrawal/send."
    ),
    TriggerKind.BUILDER_INACTIVE: (
        "Use only when the note explicitly says building has stalled, side projects are inactive, or builder mode is dormant."
    ),
}


class MockFinanceToolUseBlock:
    def __init__(self, input_data, name="create_transaction"):
        self.type = "tool_use"
        self.name = name
        self.input = input_data


class MockFinanceMessage:
    def __init__(self, tool_input):
        if isinstance(tool_input, list):
            self.content = [
                MockFinanceToolUseBlock(item["input"], item.get("name", "create_transaction"))
                for item in tool_input
            ]
        else:
            self.content = [MockFinanceToolUseBlock(tool_input)]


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


def _build_finance_context(user, job_context: str, cycle) -> str:
    from core.notes import load_skill

    today = date.today().isoformat()
    context_lines = [
        load_skill("expenditure_capture")
        or "# Expenditure Capture\nParse one finance capture into one transaction tool call.",
        f"Today: {today}",
        f"Default job context: {job_context}",
        "Use generic labels like Job A and Job B in examples or notes when needed. Do not invent real employer names.",
    ]

    if cycle:
        envelopes = list(
            Envelope.objects.filter(cycle=cycle, cycle__user=user).order_by("priority", "name")
        )
        if envelopes:
            context_lines.append("Available envelopes in the current cycle:")
            for envelope in envelopes:
                context_lines.append(f"- {envelope.name} ({envelope.category})")

    sources = list(IncomeSource.objects.filter(user=user, is_active=True).order_by("label"))
    if sources:
        context_lines.append(
            "Available income_source slugs (use these exact values when direction=in):"
        )
        for src in sources:
            context_lines.append(f"- {src.slug} ({src.label})")
        context_lines.append("If direction=in but none fit, leave income_source empty.")

    social_options = list(
        SocialContextOption.objects.filter(user=user, is_active=True).order_by("label")
    )
    if social_options:
        context_lines.append(
            "Available social_context slugs (use these exact values if signalled):"
        )
        for opt in social_options:
            context_lines.append(f"- {opt.slug} ({opt.label})")
        context_lines.append(
            "If the note does not clearly signal a social context, leave social_context empty."
        )

    context_lines.append(
        "Available trigger kinds (only use when directly evidenced by the capture note):"
    )
    for trigger_kind, _guidance in TriggerKind.choices:
        context_lines.append(f"- {trigger_kind}: {TRIGGER_GUIDANCE[trigger_kind]}")
    context_lines.append(
        "For system-level triggers like dual_pressure or telescoping_envelope, omit them unless the note itself explicitly says so."
    )

    active_debts = list(Debt.objects.filter(user=user, status=DebtStatus.ACTIVE).order_by("name"))
    if active_debts:
        context_lines.append(
            "Active debts (set debt_id when the note is a repayment towards one of these):"
        )
        for debt in active_debts:
            context_lines.append(
                f"- id={debt.pk}  {debt.name}  ({debt.kind})  balance: {debt.current_balance_kes} KES"
            )

    context_lines.append(
        "If the note contains multiple separate money events, do not guess. Return no tool call."
    )
    return "\n".join(context_lines)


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


def _extract_finance_tool_calls(message):
    transaction_calls = []
    mood_calls = []
    raw_content = []

    for block in message.content:
        block_type = getattr(block, "type", None)
        block_name = getattr(block, "name", None)
        raw_content.append(
            {
                "type": block_type or "?",
                "name": block_name,
                "text": getattr(block, "text", None),
            }
        )
        if block_type != "tool_use" or not isinstance(getattr(block, "input", None), dict):
            continue
        if block_name == "create_transaction":
            transaction_calls.append(block.input)
        elif block_name == "create_mood":
            mood_calls.append(block.input)

    return transaction_calls, mood_calls, raw_content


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
        frontend_context = str(data.get("job_context", "")).strip()
        if frontend_context:
            job_context_slug = frontend_context
        else:
            pin_cfg = FinancePinConfig.objects.filter(user=request.user).first()
            if pin_cfg and pin_cfg.default_context:
                job_context_slug = pin_cfg.default_context.slug
            else:
                job_context_slug = "personal"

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

        stable_context = _build_finance_context(request.user, job_context_slug, cycle)
        contact_hints = _extract_contact_hints(request.user, raw, job_context_slug)
        raw_for_claude = f"{raw}\n\n{contact_hints}" if contact_hints else raw

        if config("IS_CLAUDE_TESTING", default=False, cast=bool):
            message = MockFinanceMessage(
                {
                    "amount_kes": 1000,
                    "direction": "out",
                    "note": raw,
                    "context_slug": job_context_slug,
                    "confidence": 0.99,
                }
            )
        else:
            try:
                client = anthropic.Anthropic(api_key=config("ANTHROPIC_API_KEY"))
                message = client.messages.create(
                    model="claude-sonnet-4-6",
                    max_tokens=1600,
                    system=[
                        {
                            "type": "text",
                            "text": stable_context,
                            "cache_control": {"type": "ephemeral"},
                        },
                    ],
                    tools=FINANCE_CAPTURE_TOOLS,  # type: ignore[arg-type]
                    messages=[{"role": "user", "content": raw_for_claude}],
                )
            except (
                anthropic.AuthenticationError,
                anthropic.RateLimitError,
                anthropic.APIStatusError,
                anthropic.APIConnectionError,
            ) as exc:
                friendly = _friendly_anthropic_error(exc)
                AIInteraction.objects.create(
                    user=request.user,
                    raw_input=raw,
                    context=JobContext.objects.filter(slug=job_context_slug).first(),
                    claude_output={},
                    outcome=AIInteraction.Outcome.ERROR,
                    error_detail={"exception": exc.__class__.__name__, "message": str(exc)},
                )
                if isinstance(exc, anthropic.AuthenticationError):
                    http_status = 503
                elif isinstance(exc, anthropic.RateLimitError):
                    http_status = 429
                elif isinstance(exc, anthropic.BadRequestError):
                    http_status = 502
                else:
                    http_status = 502
                return Response({"error": friendly}, status=http_status)

        tool_calls, mood_tool_calls, raw_content = _extract_finance_tool_calls(message)

        if len(tool_calls) != 1:
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw,
                context=JobContext.objects.filter(slug=job_context_slug).first(),
                claude_output={"blocks": raw_content},
                outcome=AIInteraction.Outcome.ERROR,
                error_detail={
                    "exception": "InvalidToolCallCount",
                    "message": "Finance capture requires exactly one create_transaction tool call.",
                    "count": len(tool_calls),
                },
            )
            return Response({"error": "Capture one finance item at a time."}, status=422)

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
        dedupe_decision, dedupe_err = _call_dedupe_decision(payload, dedupe_candidates)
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


def _contact_hint_line(contact, mention: str | None = None) -> str:
    """Format a single contact as a hint line for Claude."""
    line = f'handle: {contact.handle or "none"} | name: {contact.full_name}'
    if contact.aliases:
        line += f" | aliases: {contact.aliases}"
    if contact.description:
        line += f" | desc: {contact.description.strip()}"
    if contact.context:
        line += f" | context: {contact.context.slug}"
    return line


def _extract_contact_hints(user, raw: str, job_context_slug: str = "") -> str:
    """
    Build a contact context block for the Claude user message.

    - @mentions found: inject only those contacts with full detail.
    - No @mentions: inject the full roster so Claude can infer who is mentioned
      and set counterparty_handle when confidence is >=95%.
    """
    mentioned_handles = re.findall(r"@(\w+)", raw)

    if mentioned_handles:
        from django.db.models import Q

        lines = []
        for handle in mentioned_handles:
            contact = Contact.objects.filter(
                Q(created_by=user) | Q(created_by__isnull=True),
                handle__iexact=handle,
            ).first()
            if not contact:
                for c in Contact.objects.filter(
                    Q(created_by=user) | Q(created_by__isnull=True),
                ).exclude(aliases=""):
                    if handle.lower() in c.parsed_aliases():
                        contact = c
                        break
            if not contact:
                continue
            lines.append(_contact_hint_line(contact, mention=handle))
        if not lines:
            return ""
        header = "[People mentioned — set counterparty_handle (exact handle, no @) if >=95% confident of match. Match on name, handle, alias, or desc:]"
        return header + "\n" + "\n".join(lines)

    # No @mentions — emit the full roster so Claude can infer
    from django.db.models import Q

    qs = (
        Contact.objects.filter(
            Q(created_by=user) | Q(created_by__isnull=True),
            is_active=True,
        )
        .select_related("context")
        .order_by("full_name")
    )
    contacts = list(qs)
    if not contacts:
        return ""
    lines = [_contact_hint_line(c) for c in contacts]
    header = "[Known contacts — set counterparty_handle (exact handle, no @) if >=95% confident the capture references one of these. Match on name, handle, alias, or desc field:]"
    return header + "\n" + "\n".join(lines)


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


def _call_claude(raw: str, stable_context: str):
    """Calls Claude and returns (transaction_output, mood_output, error_msg)."""
    if config("IS_CLAUDE_TESTING", default=False, cast=bool):
        return {"amount_kes": 1000, "direction": "out", "note": raw, "confidence": 0.99}, None, None
    try:
        client = anthropic.Anthropic(api_key=config("ANTHROPIC_API_KEY"))
        message = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=1600,
            system=[
                {"type": "text", "text": stable_context, "cache_control": {"type": "ephemeral"}}
            ],
            tools=FINANCE_CAPTURE_TOOLS,
            messages=[{"role": "user", "content": raw}],
        )
    except (
        anthropic.AuthenticationError,
        anthropic.RateLimitError,
        anthropic.APIStatusError,
        anthropic.APIConnectionError,
    ) as exc:
        return None, None, _friendly_anthropic_error(exc)

    tool_calls, mood_tool_calls, _raw_content = _extract_finance_tool_calls(message)
    if len(tool_calls) != 1:
        return None, None, "Capture one finance item at a time."
    mood_output = mood_tool_calls[0] if mood_tool_calls else None
    return tool_calls[0], mood_output, None


def _call_dedupe_decision(parsed_transaction: dict, candidates: list[dict]):
    """Return (decision, error_msg) for duplicate adjudication."""
    if not candidates:
        return {
            "decision": "new",
            "confidence": 1,
            "rationale": "No recent candidates to compare.",
        }, None

    if config("IS_CLAUDE_TESTING", default=False, cast=bool):
        return {
            "decision": "new",
            "confidence": 0.8,
            "rationale": "Test mode skips duplicate adjudication.",
        }, None

    system_prompt = (
        "You are a conservative finance duplicate checker. Compare the parsed transaction to the "
        "recent candidate transactions. Return duplicate only for the same real-world money movement, "
        "especially same SMS/bank reference, exact message, or same amount plus same counterparty and "
        "same/near-identical time. Return possible_duplicate when it may be the same transaction but "
        "there is meaningful uncertainty. Return new for separate transactions, even if the amount is the same."
    )
    payload = {
        "parsed_transaction": parsed_transaction,
        "recent_candidates": candidates,
    }

    try:
        client = anthropic.Anthropic(api_key=config("ANTHROPIC_API_KEY"))
        message = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=600,
            system=system_prompt,
            tools=[FINANCE_DEDUPE_DECISION_TOOL],
            messages=[{"role": "user", "content": json.dumps(payload, default=str)}],
        )
    except (
        anthropic.AuthenticationError,
        anthropic.RateLimitError,
        anthropic.APIStatusError,
        anthropic.APIConnectionError,
    ) as exc:
        return None, _friendly_anthropic_error(exc)

    for block in message.content:
        if (
            getattr(block, "type", None) == "tool_use"
            and getattr(block, "name", None) == "classify_finance_duplicate"
            and isinstance(getattr(block, "input", None), dict)
        ):
            return block.input, None

    return None, "Could not classify duplicate risk for that capture."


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

        frontend_context = str(data.get("job_context", "")).strip()
        if frontend_context:
            job_context_slug = frontend_context
        else:
            pin_cfg = FinancePinConfig.objects.filter(user=request.user).first()
            job_context_slug = (
                pin_cfg.default_context.slug if pin_cfg and pin_cfg.default_context else "personal"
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

        stable_context = _build_finance_context(request.user, job_context_slug, cycle)
        contact_hints = _extract_contact_hints(request.user, raw, job_context_slug)
        raw_for_claude = f"{raw}\n\n{contact_hints}" if contact_hints else raw
        logger.debug("finance_capture_preview: contact_hints=%r", contact_hints)
        claude_output, mood_output, err = _call_claude(raw_for_claude, stable_context)
        if err:
            return Response({"error": err}, status=422)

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
        dedupe_decision, dedupe_err = _call_dedupe_decision(tx_preview, dedupe_candidates)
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
