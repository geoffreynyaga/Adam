import json
import re
from typing import Any

from finance.models import FinanceCaptureReviewItem
from finance.services import capture_preview, capture_save

AUTO_SAVE_CONFIDENCE = 0.90
BULK_CHAR_THRESHOLD = 2000
BULK_EVENT_THRESHOLD = 10

_MONEY_LINE_RE = re.compile(r"\d")


def is_bulk_capture(raw: str) -> bool:
    """Return True if raw text exceeds bulk thresholds.

    Uses character count and a line-based heuristic (lines containing digits)
    as a cheap proxy for "likely money events" before calling Claude.
    """
    if len(raw) > BULK_CHAR_THRESHOLD:
        return True
    lines_with_digits = sum(1 for line in raw.splitlines() if _MONEY_LINE_RE.search(line))
    return lines_with_digits > BULK_EVENT_THRESHOLD


def queue_bulk_for_review(*, user, raw: str, source: str) -> dict[str, Any]:
    """Queue an oversized capture as a single bulk_review item without parsing."""
    review_source = (
        source
        if source in FinanceCaptureReviewItem.Source.values
        else FinanceCaptureReviewItem.Source.WEB
    )
    item = FinanceCaptureReviewItem.objects.create(
        user=user,
        raw_batch_text=raw,
        item_text=raw[:500],
        source=review_source,
        proposed_payload={"raw": raw},
        reason=FinanceCaptureReviewItem.Reason.BULK_REVIEW,
    )
    return {
        "capture_type": "bulk",
        "raw": raw,
        "saved": [],
        "review": [{"index": 0, "reason": "bulk_review", "review_item_id": item.pk}],
        "duplicates": [],
        "failed": [],
        "summary": {"saved_count": 0, "review_count": 1, "duplicate_count": 0, "failed_count": 0},
        "spoken_response": "That looked like a large batch. I set it aside for review.",
    }


def _item_raw(raw: str, claude_output: dict, index: int) -> str:
    note = str(claude_output.get("note") or "").strip()
    if note:
        return f"{note} (batch item {index + 1})"

    amount = claude_output.get("amount_kes")
    counterparty = str(claude_output.get("counterparty") or "").strip()
    parts = [str(part) for part in (amount, counterparty) if part not in (None, "")]
    if parts:
        return f"{' '.join(parts)} (batch item {index + 1})"

    return f"{raw} (batch item {index + 1})"


def _review_item(
    *,
    index: int,
    reason: str,
    raw: str,
    claude_output: dict,
    payload: dict | None = None,
    status_code: int | None = None,
) -> dict[str, Any]:
    item = {
        "index": index,
        "reason": reason,
        "raw": raw,
        "proposed_payload": claude_output,
    }
    if payload:
        item["preview"] = {"raw": raw, **payload}
    if status_code:
        item["status_code"] = status_code
    return item


def _json_safe(value):
    return json.loads(json.dumps(value, default=str))


def _review_source(source: str) -> str:
    if source in FinanceCaptureReviewItem.Source.values:
        return source
    return FinanceCaptureReviewItem.Source.WEB


def _enqueue_review_item(
    *,
    user,
    raw: str,
    source: str,
    item_text: str,
    item: dict[str, Any],
) -> dict[str, Any]:
    review = FinanceCaptureReviewItem.objects.create(
        user=user,
        raw_batch_text=raw,
        item_text=item_text,
        source=_review_source(source),
        proposed_payload=_json_safe(item),
        reason=item["reason"],
    )
    return {**item, "review_item_id": review.pk}


def _duplicate_item(*, index: int, payload: dict, claude_output: dict) -> dict[str, Any]:
    return {
        "index": index,
        "proposed_payload": claude_output,
        "duplicate_check": payload.get("duplicate_check", {}),
        "error": payload.get("error", "Duplicate transaction."),
    }


def _failed_item(
    *,
    index: int | None,
    error: str,
    claude_output: dict | None = None,
    payload: dict | None = None,
    status_code: int | None = None,
) -> dict[str, Any]:
    item = {"index": index, "error": error}
    if claude_output:
        item["proposed_payload"] = claude_output
    if payload:
        item["debug"] = payload.get("debug", payload)
    if status_code:
        item["status_code"] = status_code
    return item


def _has_usable_payload(claude_output: dict) -> bool:
    return any(
        claude_output.get(key) not in (None, "")
        for key in ("amount_kes", "counterparty", "note", "promised_to")
    )


def _spoken_response(summary: dict[str, int]) -> str:
    saved = summary["saved_count"]
    review = summary["review_count"]
    duplicates = summary["duplicate_count"]
    failed = summary["failed_count"]

    parts = []
    if saved:
        noun = "transaction" if saved == 1 else "transactions"
        parts.append(f"I saved {saved} {noun}.")
    else:
        parts.append("I did not save any transactions.")

    if review:
        noun = "item" if review == 1 else "items"
        parts.append(f"{review} {noun} need review.")
    if duplicates:
        noun = "duplicate" if duplicates == 1 else "duplicates"
        parts.append(f"I found {duplicates} {noun}.")
    if failed:
        noun = "item" if failed == 1 else "items"
        parts.append(f"{failed} {noun} could not be captured.")

    return " ".join(parts)


def _summarize(result: dict) -> dict[str, int]:
    return {
        "saved_count": len(result["saved"]),
        "review_count": len(result["review"]),
        "duplicate_count": len(result["duplicates"]),
        "failed_count": len(result["failed"]),
    }


def process_finance_batch_capture(
    *,
    request,
    raw: str,
    transaction_calls: list[dict],
    mood_calls: list[dict],
    cycle,
    job_context_slug: str,
    source: str,
) -> dict[str, Any]:
    result: dict[str, Any] = {
        "capture_type": "batch",
        "raw": raw,
        "saved": [],
        "review": [],
        "duplicates": [],
        "failed": [],
    }

    if not transaction_calls:
        result["failed"].append(
            _failed_item(index=None, error="No finance events were found in that capture.")
        )
        result["summary"] = _summarize(result)
        if source == "voice":
            result["spoken_response"] = _spoken_response(result["summary"])
        return result

    for index, claude_output in enumerate(transaction_calls):
        confidence = float(claude_output.get("confidence", 0))
        mood_for_item = [mood_calls[index]] if index < len(mood_calls) else []
        item_raw = _item_raw(raw, claude_output, index)

        if confidence < AUTO_SAVE_CONFIDENCE:
            preview_payload = None
            preview_status = None
            if confidence >= 0.7:
                preview_payload, preview_status = capture_preview.build_finance_preview_item(
                    user=request.user,
                    raw=raw,
                    claude_output=claude_output,
                    mood_output=mood_for_item[0] if mood_for_item else None,
                    cycle=cycle,
                    job_context_slug=job_context_slug,
                )
                if preview_status == 409 and not preview_payload.get("review_required"):
                    result["duplicates"].append(
                        _duplicate_item(
                            index=index,
                            payload=preview_payload,
                            claude_output=claude_output,
                        )
                    )
                    continue

            reason = "low_confidence"
            if (
                preview_payload
                and preview_payload.get("duplicate_check", {}).get("state") == "possible_duplicate"
            ):
                reason = "possible_duplicate"

            result["review"].append(
                _enqueue_review_item(
                    user=request.user,
                    raw=raw,
                    source=source,
                    item_text=item_raw,
                    item=_review_item(
                        index=index,
                        reason=reason,
                        raw=item_raw,
                        claude_output=claude_output,
                        payload=preview_payload,
                        status_code=preview_status,
                    ),
                )
            )
            continue

        payload, status_code = capture_save.save_finance_tool_output(
            request=request,
            raw=raw,
            raw_capture_text=item_raw,
            claude_output=claude_output,
            mood_tool_calls=mood_for_item,
            cycle=cycle,
            job_context_slug=job_context_slug,
            source=source,
        )

        if status_code == 201:
            payload = {key: value for key, value in payload.items() if key != "spoken_response"}
            result["saved"].append({"index": index, **payload})
            continue

        if status_code == 409 and payload.get("review_required"):
            result["review"].append(
                _enqueue_review_item(
                    user=request.user,
                    raw=raw,
                    source=source,
                    item_text=item_raw,
                    item=_review_item(
                        index=index,
                        reason=payload.get("review_reason", "possible_duplicate"),
                        raw=item_raw,
                        claude_output=claude_output,
                        payload=payload,
                        status_code=status_code,
                    ),
                )
            )
            continue

        if status_code == 409:
            result["duplicates"].append(
                _duplicate_item(index=index, payload=payload, claude_output=claude_output)
            )
            continue

        if status_code == 422 and _has_usable_payload(claude_output):
            result["review"].append(
                _enqueue_review_item(
                    user=request.user,
                    raw=raw,
                    source=source,
                    item_text=item_raw,
                    item=_review_item(
                        index=index,
                        reason="validation_error",
                        raw=item_raw,
                        claude_output=claude_output,
                        payload=payload,
                        status_code=status_code,
                    ),
                )
            )
            continue

        result["failed"].append(
            _failed_item(
                index=index,
                error=payload.get("error", "Could not capture that finance item."),
                claude_output=claude_output,
                payload=payload,
                status_code=status_code,
            )
        )

    result["summary"] = _summarize(result)
    if source == "voice":
        result["spoken_response"] = _spoken_response(result["summary"])
    return result
