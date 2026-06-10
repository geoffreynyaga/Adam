from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import JobContext
from finance.models import (
    FinanceCaptureReviewItem,
    LocationClass,
    PaymentMethod,
    Transaction,
    TransactionDirection,
    TransactionStatus,
)
from finance.services import cycle as cycle_service
from finance.services.capture import FinanceParseResult
from finance.services.capture_dedupe import (
    extract_provider_reference,
    recent_transaction_candidates,
)


class FinanceCaptureHardDedupeTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            email="finance@example.com",
            password="pass",
            first_name="Finance",
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.context = JobContext.objects.create(name="Personal", slug="personal")
        self.cycle = cycle_service.open_cycle(self.user)
        self.raw = (
            "UEL8V59YG9 Confirmed. Ksh500.00 sent to FARMA TWENTY FOUR LIMITED "
            "via BOA for account farma 24 on 21/5/26 at 10:24 AM"
        )

    def _create_transaction(self, **overrides):
        defaults = {
            "cycle": self.cycle,
            "context": self.context,
            "direction": TransactionDirection.OUT,
            "status": TransactionStatus.PAID,
            "amount_kes": Decimal("500.00"),
            "occurred_at": timezone.now().replace(second=0, microsecond=0),
            "payment_method": PaymentMethod.MPESA,
            "counterparty": "FARMA TWENTY FOUR LIMITED",
            "note": "farma 24",
            "location_class": LocationClass.UNKNOWN,
            "source": "capture",
        }
        defaults.update(overrides)
        return Transaction.objects.create(**defaults)

    def _confirm_payload(self, raw=None):
        occurred_at = timezone.now().replace(second=0, microsecond=0)
        return {
            "raw": raw or self.raw,
            "is_prespent": False,
            "confidence": 0.99,
            "trigger_kinds": [],
            "transaction": {
                "direction": TransactionDirection.OUT,
                "status": TransactionStatus.PAID,
                "amount_kes": "500.00",
                "occurred_at": occurred_at.isoformat(),
                "payment_method": PaymentMethod.MPESA,
                "counterparty": "FARMA TWENTY FOUR LIMITED",
                "note": "farma 24",
                "location_class": LocationClass.UNKNOWN,
                "alcohol_involved": False,
                "social_context": "",
                "income_source": "",
                "context": self.context.pk,
                "envelope": None,
            },
            "mood": None,
        }

    def test_extracts_mpesa_reference_from_confirmation_sms(self):
        self.assertEqual(extract_provider_reference(self.raw), "UEL8V59YG9")

    def test_confirm_capture_rejects_exact_raw_duplicate(self):
        self._create_transaction(raw_capture_text=self.raw, provider_reference="UEL8V59YG9")

        response = self.client.post(
            "/api/finance/transactions/capture/confirm/",
            self._confirm_payload(),
            format="json",
        )

        self.assertEqual(response.status_code, 409)
        self.assertEqual(Transaction.objects.count(), 1)
        self.assertEqual(response.data["duplicate_check"]["reason"], "provider_reference")

    def test_confirm_capture_saves_provider_reference_when_clear(self):
        response = self.client.post(
            "/api/finance/transactions/capture/confirm/",
            self._confirm_payload(),
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        tx = Transaction.objects.get()
        self.assertEqual(tx.provider_reference, "UEL8V59YG9")

    def test_review_confirm_uses_item_raw_not_full_batch_raw_for_duplicate_check(self):
        self._create_transaction(
            raw_capture_text="M-Pesa payment to Mark Kiplangat",
            provider_reference="UEP2D5QWDT",
        )
        review_item = FinanceCaptureReviewItem.objects.create(
            user=self.user,
            raw_batch_text=(
                "UEP2D5QWDT Confirmed. Ksh 300 sent to Mark Kiplangat.\n"
                "Card debit at Petrocity Enterprises Ltd Nairobi - likely fuel."
            ),
            item_text="Card debit at Petrocity Enterprises Ltd Nairobi - likely fuel (batch item 2)",
            source=FinanceCaptureReviewItem.Source.WEB,
            reason=FinanceCaptureReviewItem.Reason.LOW_CONFIDENCE,
            proposed_payload={
                "raw": "Card debit at Petrocity Enterprises Ltd Nairobi - likely fuel (batch item 2)",
                "preview": {
                    "transaction": {
                        "direction": TransactionDirection.OUT,
                        "status": TransactionStatus.PAID,
                        "amount_kes": "1500.00",
                        "occurred_at": timezone.now().replace(second=0, microsecond=0).isoformat(),
                        "payment_method": PaymentMethod.CARD,
                        "counterparty": "Petrocity Enterprises Ltd Nairobi",
                        "note": "likely fuel",
                        "location_class": LocationClass.UNKNOWN,
                        "alcohol_involved": False,
                        "social_context": "",
                        "income_source": "",
                        "context": self.context.pk,
                        "envelope": None,
                    },
                    "mood": None,
                },
            },
        )

        response = self.client.post(
            f"/api/finance/capture-review/{review_item.pk}/confirm/",
            {},
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(Transaction.objects.count(), 2)
        self.assertFalse(FinanceCaptureReviewItem.objects.filter(pk=review_item.pk).exists())
        saved = Transaction.objects.exclude(provider_reference="UEP2D5QWDT").get()
        self.assertEqual(
            saved.raw_capture_text,
            "Card debit at Petrocity Enterprises Ltd Nairobi - likely fuel (batch item 2)",
        )

    def test_recent_candidates_prefer_same_amount(self):
        occurred_at = timezone.now().replace(second=0, microsecond=0)
        other = self._create_transaction(
            amount_kes=Decimal("900.00"),
            occurred_at=occurred_at,
            raw_capture_text="other spend",
        )
        same = self._create_transaction(
            amount_kes=Decimal("500.00"),
            occurred_at=occurred_at - timedelta(minutes=10),
            raw_capture_text="same amount spend",
            provider_reference="ABC12345Z9",
        )

        candidates = recent_transaction_candidates(
            user=self.user,
            parsed_transaction={
                "amount_kes": "500.00",
                "direction": TransactionDirection.OUT,
                "occurred_at": occurred_at.isoformat(),
            },
        )

        self.assertEqual(candidates[0]["id"], same.pk)
        self.assertTrue(candidates[0]["amount_match"])
        self.assertIn(other.pk, [candidate["id"] for candidate in candidates])

    @patch("finance.services.capture_preview.call_dedupe_decision")
    @patch("finance.api.capture_views.parse_finance_capture")
    def test_preview_surfaces_possible_duplicate_warning(self, mock_parse_capture, mock_dedupe):
        occurred_at = timezone.now().replace(second=0, microsecond=0)
        existing = self._create_transaction(
            amount_kes=Decimal("500.00"),
            occurred_at=occurred_at,
            raw_capture_text="old related capture",
        )
        mock_parse_capture.return_value = FinanceParseResult(
            transaction_calls=[
                {
                    "amount_kes": 500,
                    "direction": TransactionDirection.OUT,
                    "note": "farma 24",
                    "context_slug": self.context.slug,
                    "confidence": 0.99,
                    "occurred_at": occurred_at.isoformat(),
                    "payment_method": PaymentMethod.MPESA,
                    "counterparty": "FARMA TWENTY FOUR LIMITED",
                }
            ],
            mood_calls=[],
        )
        mock_dedupe.return_value = (
            {
                "decision": "possible_duplicate",
                "candidate_id": existing.pk,
                "confidence": 0.74,
                "rationale": "Same amount and merchant on the same day.",
            },
            None,
        )

        response = self.client.post(
            "/api/finance/transactions/capture/preview/",
            {
                "raw": "paid 500 to FARMA TWENTY FOUR LIMITED",
                "job_context": self.context.slug,
                "cycle_id": self.cycle.pk,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["duplicate_check"]["state"], "possible_duplicate")
        self.assertEqual(response.data["duplicate_check"]["candidate"]["id"], existing.pk)
        self.assertIn("Possible duplicate", response.data["warnings"][0])

    @patch("finance.services.capture_preview.call_dedupe_decision")
    @patch("finance.services.capture_save.call_dedupe_decision")
    @patch("finance.api.capture_views.parse_finance_capture")
    def test_batch_capture_saves_confident_items_and_reviews_uncertain(
        self, mock_parse_capture, mock_save_dedupe, mock_preview_dedupe
    ):
        occurred_at = timezone.now().replace(second=0, microsecond=0)
        mock_parse_capture.return_value = FinanceParseResult(
            transaction_calls=[
                {
                    "amount_kes": 600,
                    "direction": TransactionDirection.OUT,
                    "note": "ice cream",
                    "context_slug": self.context.slug,
                    "confidence": 0.95,
                    "occurred_at": occurred_at.isoformat(),
                    "payment_method": PaymentMethod.MPESA,
                    "counterparty": "Ice Cream Shop",
                },
                {
                    "amount_kes": 200,
                    "direction": TransactionDirection.OUT,
                    "note": "groceries",
                    "context_slug": self.context.slug,
                    "confidence": 0.91,
                    "occurred_at": occurred_at.isoformat(),
                    "payment_method": PaymentMethod.MPESA,
                    "counterparty": "Grocer",
                },
                {
                    "amount_kes": 100000,
                    "direction": TransactionDirection.OUT,
                    "note": "investment",
                    "context_slug": self.context.slug,
                    "confidence": 0.85,
                    "occurred_at": occurred_at.isoformat(),
                    "payment_method": PaymentMethod.BANK_TRANSFER,
                    "counterparty": "Broker",
                },
            ],
            mood_calls=[],
        )
        mock_save_dedupe.return_value = (
            {"decision": "new", "confidence": 0.9, "rationale": "Different transaction."},
            None,
        )
        mock_preview_dedupe.return_value = (
            {"decision": "new", "confidence": 0.9, "rationale": "Different transaction."},
            None,
        )

        response = self.client.post(
            "/api/finance/transactions/capture/batch/",
            {
                "raw": "Spent 600 on ice cream, 200 groceries, 100k investment",
                "job_context": self.context.slug,
                "source": "voice",
                "is_voice": True,
                "cycle_id": self.cycle.pk,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["capture_type"], "batch")
        self.assertEqual(response.data["summary"]["saved_count"], 2)
        self.assertEqual(response.data["summary"]["review_count"], 1)
        self.assertEqual(response.data["review"][0]["reason"], "low_confidence")
        review_item_id = response.data["review"][0]["review_item_id"]
        self.assertIn("spoken_response", response.data)
        self.assertEqual(Transaction.objects.count(), 2)
        self.assertEqual(FinanceCaptureReviewItem.objects.count(), 1)
        self.assertNotIn("spoken_response", response.data["saved"][0])
        mock_parse_capture.assert_called_once()
        self.assertTrue(mock_parse_capture.call_args.kwargs["allow_multiple"])

        list_response = self.client.get("/api/finance/capture-review/")
        self.assertEqual(list_response.status_code, 200)
        self.assertEqual(len(list_response.data), 1)
        self.assertEqual(list_response.data[0]["id"], review_item_id)

        confirm_response = self.client.post(
            f"/api/finance/capture-review/{review_item_id}/confirm/",
            {},
            format="json",
        )
        self.assertEqual(confirm_response.status_code, 201)
        self.assertEqual(Transaction.objects.count(), 3)
        self.assertFalse(FinanceCaptureReviewItem.objects.filter(pk=review_item_id).exists())

    @patch("finance.services.capture_save.call_dedupe_decision")
    @patch("finance.api.capture_views.parse_finance_capture")
    def test_batch_capture_routes_possible_duplicates_to_review(
        self, mock_parse_capture, mock_dedupe
    ):
        occurred_at = timezone.now().replace(second=0, microsecond=0)
        existing = self._create_transaction(
            amount_kes=Decimal("500.00"),
            occurred_at=occurred_at,
            raw_capture_text="old related capture",
        )
        mock_parse_capture.return_value = FinanceParseResult(
            transaction_calls=[
                {
                    "amount_kes": 500,
                    "direction": TransactionDirection.OUT,
                    "note": "farma 24",
                    "context_slug": self.context.slug,
                    "confidence": 0.96,
                    "occurred_at": occurred_at.isoformat(),
                    "payment_method": PaymentMethod.MPESA,
                    "counterparty": "FARMA TWENTY FOUR LIMITED",
                }
            ],
            mood_calls=[],
        )
        mock_dedupe.return_value = (
            {
                "decision": "possible_duplicate",
                "candidate_id": existing.pk,
                "confidence": 0.74,
                "rationale": "Same amount and merchant on the same day.",
            },
            None,
        )

        response = self.client.post(
            "/api/finance/transactions/capture/batch/",
            {
                "raw": "paid 500 to FARMA TWENTY FOUR LIMITED",
                "job_context": self.context.slug,
                "source": "voice",
                "is_voice": True,
                "cycle_id": self.cycle.pk,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["summary"]["saved_count"], 0)
        self.assertEqual(response.data["summary"]["review_count"], 1)
        self.assertEqual(response.data["summary"]["duplicate_count"], 0)
        self.assertEqual(response.data["review"][0]["reason"], "possible_duplicate")
        review_item_id = response.data["review"][0]["review_item_id"]
        self.assertEqual(FinanceCaptureReviewItem.objects.count(), 1)
        self.assertEqual(Transaction.objects.count(), 1)

        discard_response = self.client.post(
            f"/api/finance/capture-review/{review_item_id}/discard/",
            {},
            format="json",
        )
        self.assertEqual(discard_response.status_code, 200)
        self.assertFalse(FinanceCaptureReviewItem.objects.filter(pk=review_item_id).exists())
        self.assertEqual(Transaction.objects.count(), 1)
