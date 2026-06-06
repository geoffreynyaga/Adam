from django.utils import timezone

from finance.models import FinanceCaptureReviewItem
from finance.services import capture_save


def _payload_from_review_item(review_item: FinanceCaptureReviewItem) -> dict | None:
    stored = dict(review_item.proposed_payload or {})
    preview = stored.get("preview") if isinstance(stored.get("preview"), dict) else {}

    if preview.get("transaction") or preview.get("prespent"):
        return preview

    proposed_transaction = preview.get("proposed_transaction") or stored.get("proposed_transaction")
    if proposed_transaction:
        return {
            "raw": preview.get("raw") or stored.get("raw") or review_item.raw_batch_text,
            "is_prespent": False,
            "confidence": preview.get("confidence") or stored.get("confidence") or 1.0,
            "trigger_kinds": preview.get("trigger_kinds") or stored.get("trigger_kinds") or [],
            "transaction": proposed_transaction,
            "mood": preview.get("mood") or stored.get("mood"),
        }

    return None


def pending_review_items(user):
    return FinanceCaptureReviewItem.objects.filter(
        user=user, status=FinanceCaptureReviewItem.Status.PENDING
    ).order_by("-created_at")


def confirm_review_item(*, request, review_item: FinanceCaptureReviewItem, data: dict, cycle):
    if review_item.status != FinanceCaptureReviewItem.Status.PENDING:
        return {"detail": "Review item is no longer pending."}, 409

    payload = dict(data) if data else _payload_from_review_item(review_item)
    if not payload:
        return {
            "detail": "Review item needs an edited transaction or prespent payload before confirm."
        }, 422

    payload.setdefault("raw", review_item.raw_batch_text)
    result, status_code = capture_save.save_confirmed_finance_capture(
        request=request,
        data=payload,
        cycle=cycle,
    )
    if status_code == 201:
        review_item.status = FinanceCaptureReviewItem.Status.CONFIRMED
        review_item.reviewed_at = timezone.now()
        review_item.save(update_fields=["status", "reviewed_at"])
        result["review_item_id"] = review_item.pk

    return result, status_code


def discard_review_item(review_item: FinanceCaptureReviewItem):
    if review_item.status != FinanceCaptureReviewItem.Status.PENDING:
        return {"detail": "Review item is no longer pending."}, 409

    review_item.status = FinanceCaptureReviewItem.Status.DISCARDED
    review_item.reviewed_at = timezone.now()
    review_item.save(update_fields=["status", "reviewed_at"])
    return {"discarded": True, "review_item_id": review_item.pk}, 200
