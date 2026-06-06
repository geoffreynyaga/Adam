import json
import re
from datetime import timedelta
from decimal import Decimal, InvalidOperation
from typing import Any

import anthropic
from decouple import config
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from finance.models import Transaction
from finance.services.capture import friendly_anthropic_error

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

MPESA_REFERENCE_PATTERNS = [
    re.compile(r"^\s*([A-Z0-9]{8,14})\s+Confirmed\b", re.IGNORECASE),
    re.compile(
        r"\bM-?PESA(?:\s+transaction)?\s+(?:code|id|ref(?:erence)?)[:\s#-]*([A-Z0-9]{8,20})\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(?:transaction|receipt|reference|ref)\s+(?:no\.?|number|id|code)?[:\s#-]*([A-Z0-9]{8,20})\b",
        re.IGNORECASE,
    ),
]


def normalize_capture_text(text: str | None) -> str:
    if not text:
        return ""
    return " ".join("".join(ch.lower() if ch.isalnum() else " " for ch in str(text)).split())


def normalize_provider_reference(value: str | None) -> str:
    if not value:
        return ""
    return re.sub(r"[^A-Z0-9]", "", str(value).upper())


def _looks_like_provider_reference(value: str) -> bool:
    token = normalize_provider_reference(value)
    if len(token) < 8 or len(token) > 20:
        return False
    return any(ch.isalpha() for ch in token) and any(ch.isdigit() for ch in token)


def extract_provider_reference(raw: str | None) -> str:
    if not raw:
        return ""
    for pattern in MPESA_REFERENCE_PATTERNS:
        match = pattern.search(raw)
        if not match:
            continue
        token = normalize_provider_reference(match.group(1))
        if _looks_like_provider_reference(token):
            return token
    return ""


def compact_transaction(tx: Transaction) -> dict[str, Any]:
    return {
        "id": tx.pk,
        "amount_kes": str(tx.amount_kes),
        "occurred_at": tx.occurred_at.isoformat() if tx.occurred_at else None,
        "counterparty": tx.counterparty,
        "payment_method": tx.payment_method,
        "note": tx.note,
        "provider_reference": tx.provider_reference,
    }


def _as_decimal(value: Any) -> Decimal | None:
    if value in (None, ""):
        return None
    try:
        return Decimal(str(value)).quantize(Decimal("0.01"))
    except (InvalidOperation, TypeError, ValueError):
        return None


def _as_datetime(value: Any):
    if not value:
        return None
    if hasattr(value, "date"):
        dt = value
    elif isinstance(value, str):
        dt = parse_datetime(value)
    else:
        return None
    if not dt:
        return None
    if timezone.is_naive(dt):
        return timezone.make_aware(dt, timezone.get_current_timezone())
    return dt


def recent_transaction_candidates(
    *,
    user,
    parsed_transaction: dict[str, Any],
    days: int = 3,
    limit: int = 20,
) -> list[dict[str, Any]]:
    amount = _as_decimal(parsed_transaction.get("amount_kes"))
    occurred_at = _as_datetime(parsed_transaction.get("occurred_at")) or timezone.now()
    start = occurred_at - timedelta(days=days)
    end = occurred_at + timedelta(days=1)

    qs = (
        Transaction.objects.filter(
            cycle__user=user,
            occurred_at__gte=start,
            occurred_at__lte=end,
        )
        .select_related("cycle")
        .order_by("-occurred_at")
    )

    if parsed_transaction.get("direction"):
        qs = qs.filter(direction=parsed_transaction["direction"])

    rows = list(qs[:200])
    if amount is not None:
        rows.sort(key=lambda tx: (tx.amount_kes != amount, -tx.occurred_at.timestamp()))

    candidates = []
    for tx in rows[:limit]:
        item = compact_transaction(tx)
        item["amount_match"] = amount is not None and tx.amount_kes == amount
        item["minutes_from_parsed_time"] = round(
            abs((tx.occurred_at - occurred_at).total_seconds()) / 60
        )
        candidates.append(item)
    return candidates


def find_hard_duplicate(
    *,
    user,
    raw: str | None,
    provider_reference: str | None = None,
) -> dict[str, Any] | None:
    raw_value = str(raw or "").strip()
    raw_norm = normalize_capture_text(raw_value)
    reference = normalize_provider_reference(provider_reference) or extract_provider_reference(
        raw_value
    )

    qs = (
        Transaction.objects.filter(cycle__user=user).select_related("cycle").order_by("-created_at")
    )

    if reference:
        tx = qs.filter(provider_reference__iexact=reference).first()
        if tx:
            return {
                "reason": "provider_reference",
                "message": f"Transaction reference {reference} was already captured.",
                "transaction": compact_transaction(tx),
            }

    if raw_value:
        tx = qs.filter(raw_capture_text__iexact=raw_value).first()
        if tx:
            return {
                "reason": "raw_capture_text",
                "message": "That exact capture text was already saved.",
                "transaction": compact_transaction(tx),
            }

    if raw_norm:
        for tx in qs.exclude(raw_capture_text="")[:1000]:
            if normalize_capture_text(tx.raw_capture_text) == raw_norm:
                return {
                    "reason": "raw_capture_text",
                    "message": "That exact capture text was already saved.",
                    "transaction": compact_transaction(tx),
                }

    return None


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
