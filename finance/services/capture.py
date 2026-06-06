import json
import logging
import re
from dataclasses import dataclass, field
from datetime import date
from typing import Any

import anthropic
from decouple import config

from core.notes import load_skill
from finance.models import (
    Debt,
    DebtStatus,
    Envelope,
    FinanceCycle,
    FinancePinConfig,
    IncomeSource,
    SocialContextOption,
    TriggerKind,
)
from intelligence.tools import FINANCE_CAPTURE_TOOLS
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


@dataclass
class FinanceParseResult:
    transaction_calls: list[dict[str, Any]] = field(default_factory=list)
    mood_calls: list[dict[str, Any]] = field(default_factory=list)
    raw_content: list[dict[str, Any]] = field(default_factory=list)
    error: str = ""
    status_code: int = 422
    error_detail: dict[str, Any] = field(default_factory=dict)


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


def friendly_anthropic_error(exc: Exception) -> str:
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


def anthropic_error_status(exc: Exception) -> int:
    if isinstance(exc, anthropic.AuthenticationError):
        return 503
    if isinstance(exc, anthropic.RateLimitError):
        return 429
    return 502


def default_job_context_slug(user, frontend_context: str = "") -> str:
    frontend_context = frontend_context.strip()
    if frontend_context:
        return frontend_context

    pin_cfg = FinancePinConfig.objects.filter(user=user).select_related("default_context").first()
    if pin_cfg and pin_cfg.default_context:
        return pin_cfg.default_context.slug
    return "personal"


def build_finance_context(
    user, job_context: str, cycle: FinanceCycle | None, allow_multiple: bool = False
) -> str:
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

    if allow_multiple:
        context_lines.append(
            "Call create_transaction once per distinct money event. Preserve shared date, payment method, and context where clearly stated."
        )
    else:
        context_lines.append(
            "If the note contains multiple separate money events, do not guess. Return no tool call."
        )
    return "\n".join(context_lines)


def contact_hint_line(contact, mention: str | None = None) -> str:
    line = f'handle: {contact.handle or "none"} | name: {contact.full_name}'
    if contact.aliases:
        line += f" | aliases: {contact.aliases}"
    if contact.description:
        line += f" | desc: {contact.description.strip()}"
    if contact.context:
        line += f" | context: {contact.context.slug}"
    return line


def extract_contact_hints(user, raw: str, job_context_slug: str = "") -> str:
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
                for candidate in Contact.objects.filter(
                    Q(created_by=user) | Q(created_by__isnull=True),
                ).exclude(aliases=""):
                    if handle.lower() in candidate.parsed_aliases():
                        contact = candidate
                        break
            if not contact:
                continue
            lines.append(contact_hint_line(contact, mention=handle))
        if not lines:
            return ""
        header = "[People mentioned - set counterparty_handle (exact handle, no @) if >=95% confident of match. Match on name, handle, alias, or desc:]"
        return header + "\n" + "\n".join(lines)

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
    lines = [contact_hint_line(contact) for contact in contacts]
    header = "[Known contacts - set counterparty_handle (exact handle, no @) if >=95% confident the capture references one of these. Match on name, handle, alias, or desc field:]"
    return header + "\n" + "\n".join(lines)


def extract_finance_tool_calls(message) -> tuple[list[dict], list[dict], list[dict]]:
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


def parse_finance_capture(
    *,
    user,
    raw: str,
    job_context_slug: str,
    cycle: FinanceCycle | None,
    allow_multiple: bool = False,
    source: str = "web",
) -> FinanceParseResult:
    stable_context = build_finance_context(
        user, job_context_slug, cycle, allow_multiple=allow_multiple
    )
    contact_hints = extract_contact_hints(user, raw, job_context_slug)
    raw_for_claude = f"{raw}\n\n{contact_hints}" if contact_hints else raw
    logger.debug("finance_capture_parse: source=%s contact_hints=%r", source, contact_hints)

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
            return FinanceParseResult(
                error=friendly_anthropic_error(exc),
                status_code=anthropic_error_status(exc),
                error_detail={"exception": exc.__class__.__name__, "message": str(exc)},
            )

    transaction_calls, mood_calls, raw_content = extract_finance_tool_calls(message)
    if not allow_multiple and len(transaction_calls) != 1:
        return FinanceParseResult(
            transaction_calls=transaction_calls,
            mood_calls=mood_calls,
            raw_content=raw_content,
            error="Capture one finance item at a time.",
            status_code=422,
            error_detail={
                "exception": "InvalidToolCallCount",
                "message": "Finance capture requires exactly one create_transaction tool call.",
                "count": len(transaction_calls),
            },
        )

    return FinanceParseResult(
        transaction_calls=transaction_calls,
        mood_calls=mood_calls,
        raw_content=raw_content,
    )


def call_dedupe_decision(parsed_transaction: dict, candidates: list[dict]):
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
        return None, friendly_anthropic_error(exc)

    for block in message.content:
        if (
            getattr(block, "type", None) == "tool_use"
            and getattr(block, "name", None) == "classify_finance_duplicate"
            and isinstance(getattr(block, "input", None), dict)
        ):
            return block.input, None

    return None, "Could not classify duplicate risk for that capture."
