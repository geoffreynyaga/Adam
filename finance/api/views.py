import hashlib
import json
from datetime import date, timedelta
from pathlib import Path

from django.conf import settings
from django.db import transaction as db_transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from finance.models import (
    CommitmentStatus,
    CooldownState,
    CycleStatus,
    Debt,
    Envelope,
    FinanceAnalysis,
    FinanceAnalysisStatus,
    FinanceCaptureReviewItem,
    FinanceGoal,
    FinancePinConfig,
    FinancialCommitment,
    IncomeSource,
    InterContextTransfer,
    PreSpentLedger,
    RegulationSubstitute,
    SocialContextOption,
    StatementImport,
    Transaction,
)
from finance.services import capture_review
from finance.services import cooldown as cooldown_service
from finance.services import cycle as cycle_service
from finance.services.runway import compute_snapshot

from .serializers import (
    DebtSerializer,
    EnvelopeSerializer,
    FinanceAnalysisSerializer,
    FinanceCaptureReviewItemSerializer,
    FinanceCycleSerializer,
    FinanceGoalSerializer,
    FinanceSettingsSerializer,
    FinancialCommitmentSerializer,
    IncomeSourceSerializer,
    InterContextTransferSerializer,
    PinSetSerializer,
    PinUnlockSerializer,
    PreSpentLedgerSerializer,
    RegulationSubstituteSerializer,
    RunwaySnapshotSerializer,
    SocialContextOptionSerializer,
    StatementImportSerializer,
    TransactionCreateSerializer,
    TransactionSerializer,
)


def _check_pin(request: Request) -> bool:
    try:
        pin_cfg = request.user.finance_pin
    except FinancePinConfig.DoesNotExist:
        return True

    # v1 rule: if no PIN has been configured yet, finance stays open.
    if not pin_cfg.pin_hash:
        return True

    unlocked_at = pin_cfg.last_unlocked_at
    if not unlocked_at:
        return False

    elapsed = (timezone.now() - unlocked_at).total_seconds() / 60
    return elapsed <= pin_cfg.unlock_ttl_minutes


class PinUnlockView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        ser = PinUnlockSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        raw_pin = ser.validated_data["pin"]
        pin_hash = hashlib.sha256(raw_pin.encode()).hexdigest()

        try:
            pin_cfg = request.user.finance_pin
        except FinancePinConfig.DoesNotExist:
            return Response({"detail": "PIN not set."}, status=status.HTTP_403_FORBIDDEN)

        if pin_cfg.pin_hash != pin_hash:
            return Response({"detail": "Incorrect PIN."}, status=status.HTTP_403_FORBIDDEN)

        pin_cfg.last_unlocked_at = timezone.now()
        pin_cfg.save(update_fields=["last_unlocked_at"])
        return Response({"unlocked": True})


class PinStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        has_pin = FinancePinConfig.objects.filter(user=request.user).exists()
        return Response({"has_pin": has_pin})


class PinSetView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        ser = PinSetSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        raw_pin = ser.validated_data["pin"]
        pin_hash = hashlib.sha256(raw_pin.encode()).hexdigest()
        FinancePinConfig.objects.update_or_create(
            user=request.user,
            defaults={"pin_hash": pin_hash},
        )
        return Response({"set": True})


class FinanceSettingsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        pin_cfg = FinancePinConfig.objects.filter(user=request.user).first()
        return Response(
            {
                "default_context": pin_cfg.default_context_id if pin_cfg else None,
                "default_payment_method": pin_cfg.default_payment_method if pin_cfg else "",
            }
        )

    def patch(self, request: Request) -> Response:
        pin_cfg, _ = FinancePinConfig.objects.get_or_create(
            user=request.user,
            defaults={"pin_hash": ""},
        )
        ser = FinanceSettingsSerializer(pin_cfg, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        pin_cfg.refresh_from_db()
        return Response(
            {
                "default_context": pin_cfg.default_context_id,
                "default_payment_method": pin_cfg.default_payment_method,
            }
        )


class FinanceCaptureReviewListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        items = capture_review.pending_review_items(request.user)
        return Response(FinanceCaptureReviewItemSerializer(items, many=True).data)


class FinanceCaptureReviewConfirmView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        review_item = FinanceCaptureReviewItem.objects.filter(pk=pk, user=request.user).first()
        if not review_item:
            return Response(status=status.HTTP_404_NOT_FOUND)

        cycle = cycle_service.current_cycle(request.user)
        if not cycle:
            cycle = cycle_service.open_cycle(request.user)

        payload, status_code = capture_review.confirm_review_item(
            request=request,
            review_item=review_item,
            data=request.data,
            cycle=cycle,
        )
        return Response(payload, status=status_code)


class FinanceCaptureReviewDiscardView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        review_item = FinanceCaptureReviewItem.objects.filter(pk=pk, user=request.user).first()
        if not review_item:
            return Response(status=status.HTTP_404_NOT_FOUND)

        payload, status_code = capture_review.discard_review_item(review_item)
        return Response(payload, status=status_code)


class CurrentCycleView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        cycle = cycle_service.current_cycle(request.user)
        if not cycle:
            cycle = cycle_service.open_cycle(request.user)

        ser = FinanceCycleSerializer(cycle)
        return Response(ser.data)


class CloseCycleView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        cycle = cycle_service.current_cycle(request.user)
        if not cycle:
            return Response({"detail": "No open cycle."}, status=status.HTTP_404_NOT_FOUND)

        cycle.status = CycleStatus.CLOSED
        cycle.closed_at = timezone.now()
        cycle.save(update_fields=["status", "closed_at"])

        from finance.tasks import _trigger_cycle_close_tasks

        _trigger_cycle_close_tasks(cycle)

        new_cycle = cycle_service.open_cycle(request.user)
        return Response(
            {
                "closed": True,
                "closed_cycle_id": cycle.pk,
                "new_cycle": FinanceCycleSerializer(new_cycle).data,
            }
        )


class EnvelopeListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        cycle_id = request.query_params.get("cycle")
        if cycle_id:
            envelopes = Envelope.objects.filter(
                cycle_id=cycle_id, cycle__user=request.user
            ).order_by("priority", "name")
        else:
            cycle = cycle_service.current_cycle(request.user)
            envelopes = (
                Envelope.objects.filter(cycle=cycle).order_by("priority", "name") if cycle else []
            )

        ser = EnvelopeSerializer(envelopes, many=True)
        return Response(ser.data)

    def post(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        cycle = cycle_service.current_cycle(request.user)
        if not cycle:
            cycle = cycle_service.open_cycle(request.user)

        ser = EnvelopeSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save(cycle=cycle)
        return Response(ser.data, status=status.HTTP_201_CREATED)


class EnvelopeDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        envelope = Envelope.objects.filter(pk=pk, cycle__user=request.user).first()
        if not envelope:
            return Response(status=status.HTTP_404_NOT_FOUND)

        ser = EnvelopeSerializer(envelope, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        envelope = Envelope.objects.filter(pk=pk, cycle__user=request.user).first()
        if not envelope:
            return Response(status=status.HTTP_404_NOT_FOUND)

        if envelope.commitment_id:
            return Response(
                {
                    "detail": "Commitment-backed envelopes cannot be deleted directly. End the commitment instead."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        envelope.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class IncomeSourceListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        qs = IncomeSource.objects.filter(user=request.user)
        return Response(IncomeSourceSerializer(qs, many=True).data)

    def post(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        ser = IncomeSourceSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save(user=request.user)
        return Response(ser.data, status=status.HTTP_201_CREATED)


class IncomeSourceDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        source = IncomeSource.objects.filter(pk=pk, user=request.user).first()
        if not source:
            return Response(status=status.HTTP_404_NOT_FOUND)

        ser = IncomeSourceSerializer(source, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        source = IncomeSource.objects.filter(pk=pk, user=request.user).first()
        if not source:
            return Response(status=status.HTTP_404_NOT_FOUND)

        source.is_active = False
        source.save(update_fields=["is_active", "updated_at"])
        return Response({"deactivated": True})


class SocialContextListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        qs = SocialContextOption.objects.filter(user=request.user)
        return Response(SocialContextOptionSerializer(qs, many=True).data)

    def post(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        ser = SocialContextOptionSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save(user=request.user)
        return Response(ser.data, status=status.HTTP_201_CREATED)


class SocialContextDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        option = SocialContextOption.objects.filter(pk=pk, user=request.user).first()
        if not option:
            return Response(status=status.HTTP_404_NOT_FOUND)

        ser = SocialContextOptionSerializer(option, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        option = SocialContextOption.objects.filter(pk=pk, user=request.user).first()
        if not option:
            return Response(status=status.HTTP_404_NOT_FOUND)

        option.is_active = False
        option.save(update_fields=["is_active", "updated_at"])
        return Response({"deactivated": True})


class SocialContextSeedDefaultsView(APIView):
    """Seed the caller's SocialContextOption rows from the project-root JSON file.

    Only creates rows that do not already exist for this user (by slug). Returns
    the full current list so the frontend can refresh in one round-trip.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        seed_path = Path(settings.BASE_DIR) / "default_social_contexts.json"
        if not seed_path.exists():
            return Response(
                {"detail": "default_social_contexts.json not found at project root."},
                status=status.HTTP_404_NOT_FOUND,
            )

        try:
            payload = json.loads(seed_path.read_text())
        except json.JSONDecodeError as exc:
            return Response(
                {"detail": f"Seed file is not valid JSON: {exc}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        options = payload.get("options") if isinstance(payload, dict) else None
        if not isinstance(options, list):
            return Response(
                {"detail": 'Seed file must have a top-level "options" list.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        existing = set(
            SocialContextOption.objects.filter(user=request.user).values_list("slug", flat=True)
        )
        created = 0
        for row in options:
            slug = (row.get("slug") or "").strip()
            label = (row.get("label") or "").strip()
            if not slug or not label or slug in existing:
                continue
            SocialContextOption.objects.create(
                user=request.user, slug=slug, label=label, is_active=True
            )
            created += 1

        qs = SocialContextOption.objects.filter(user=request.user)
        return Response(
            {
                "created": created,
                "options": SocialContextOptionSerializer(qs, many=True).data,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class CommitmentListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        qs = FinancialCommitment.objects.filter(user=request.user)
        return Response(FinancialCommitmentSerializer(qs, many=True).data)

    def post(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        ser = FinancialCommitmentSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        commitment = ser.save(user=request.user)

        if commitment.status == CommitmentStatus.ACTIVE:
            cycle = cycle_service.current_cycle(request.user) or cycle_service.open_cycle(
                request.user
            )
            if commitment.start_date <= cycle.cycle_end_date:
                cycle_service.seed_envelope_for_commitment(cycle, commitment)

        return Response(
            FinancialCommitmentSerializer(commitment).data, status=status.HTTP_201_CREATED
        )


class CommitmentDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        commitment = FinancialCommitment.objects.filter(pk=pk, user=request.user).first()
        if not commitment:
            return Response(status=status.HTTP_404_NOT_FOUND)

        ser = FinancialCommitmentSerializer(commitment, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    def delete(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        commitment = FinancialCommitment.objects.filter(pk=pk, user=request.user).first()
        if not commitment:
            return Response(status=status.HTTP_404_NOT_FOUND)

        commitment.status = CommitmentStatus.CANCELLED
        commitment.save(update_fields=["status", "updated_at"])
        return Response({"cancelled": True})


class TransactionListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        cycle_id = request.query_params.get("cycle")
        if cycle_id:
            qs = (
                Transaction.objects.filter(cycle_id=cycle_id, cycle__user=request.user)
                .prefetch_related("moods")
                .order_by("-occurred_at")
            )
        else:
            cycle = cycle_service.current_cycle(request.user)
            qs = (
                Transaction.objects.filter(cycle=cycle)
                .prefetch_related("moods")
                .order_by("-occurred_at")
                if cycle
                else Transaction.objects.none()
            )

        ser = TransactionSerializer(qs, many=True)
        return Response(ser.data)

    def post(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        cycle = cycle_service.current_cycle(request.user)
        if not cycle:
            cycle = cycle_service.open_cycle(request.user)

        ser = TransactionCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        tx = ser.save(cycle=cycle, source="manual", is_reviewed=True)
        return Response(TransactionSerializer(tx).data, status=status.HTTP_201_CREATED)


class TransactionDeleteView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        try:
            tx = Transaction.objects.get(pk=pk, cycle__user=request.user)
        except Transaction.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)

        ser = TransactionCreateSerializer(tx, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        tx = ser.save()
        return Response(TransactionSerializer(tx).data)

    def delete(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        try:
            tx = Transaction.objects.get(pk=pk, cycle__user=request.user)
        except Transaction.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)

        deleted_task_id = None
        with db_transaction.atomic():
            if tx.pair_id:
                from tasks.models import Task

                task = Task.objects.filter(pair_id=tx.pair_id).first()
                if task:
                    deleted_task_id = task.pk
                    task.delete()
            tx.delete()

        return Response({"deleted": True, "paired_task_deleted": deleted_task_id})


class DebtListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        debts = Debt.objects.filter(user=request.user)
        return Response(DebtSerializer(debts, many=True).data)

    def post(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        ser = DebtSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save(user=request.user)
        return Response(ser.data, status=status.HTTP_201_CREATED)


class DebtDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        try:
            debt = Debt.objects.get(pk=pk, user=request.user)
        except Debt.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)

        ser = DebtSerializer(debt, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)


class PreSpentListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        qs = PreSpentLedger.objects.filter(user=request.user).order_by("-promised_at")
        return Response(PreSpentLedgerSerializer(qs, many=True).data)

    def post(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        ser = PreSpentLedgerSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save(user=request.user)
        return Response(ser.data, status=status.HTTP_201_CREATED)


class PreSpentHonourView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        try:
            prespent = PreSpentLedger.objects.get(pk=pk, user=request.user)
        except PreSpentLedger.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)

        if prespent.cooldown_state not in (CooldownState.IN_REVIEW, CooldownState.NOT_APPLICABLE):
            return Response({"detail": "Already resolved."}, status=status.HTTP_400_BAD_REQUEST)

        tx = cooldown_service.honour(prespent)
        if not tx:
            return Response({"detail": "No open cycle."}, status=status.HTTP_400_BAD_REQUEST)

        return Response({"honoured": True, "transaction_id": tx.pk})


class PreSpentCancelView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        try:
            prespent = PreSpentLedger.objects.get(pk=pk, user=request.user)
        except PreSpentLedger.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)

        mode = request.query_params.get("mode", "soft")
        draft = cooldown_service.cancel(prespent, mode=mode)
        return Response({"cancelled": True, "draft_message": draft})


class RunwayTodayView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        cycle = cycle_service.current_cycle(request.user)
        if not cycle:
            return Response({"detail": "No open cycle."}, status=status.HTTP_404_NOT_FOUND)

        today = date.today()
        snapshot = compute_snapshot(cycle, today)

        return Response(RunwaySnapshotSerializer(snapshot).data)


class RegulationSubstituteListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        qs = RegulationSubstitute.objects.filter(user=request.user)
        return Response(RegulationSubstituteSerializer(qs, many=True).data)

    def post(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        ser = RegulationSubstituteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save(user=request.user)
        return Response(ser.data, status=status.HTTP_201_CREATED)


class StatementUploadView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser]

    def post(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        source = request.data.get("source")
        raw_file = request.FILES.get("file")

        if not source or not raw_file:
            return Response(
                {"detail": "source and file required."}, status=status.HTTP_400_BAD_REQUEST
            )

        imp = StatementImport.objects.create(
            user=request.user,
            source=source,
            raw_file=raw_file,
            status="pending",
        )
        return Response(StatementImportSerializer(imp).data, status=status.HTTP_201_CREATED)


class FinanceGoalListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        qs = FinanceGoal.objects.filter(user=request.user)
        return Response(FinanceGoalSerializer(qs, many=True).data)

    def post(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        ser = FinanceGoalSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ser.save(user=request.user)
        return Response(ser.data, status=status.HTTP_201_CREATED)


class InterContextTransferListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        qs = (
            InterContextTransfer.objects.filter(from_context__created_by=request.user)
            .select_related("from_context", "to_context", "settles_transfer")
            .order_by("-occurred_at", "-id")
        )
        return Response(InterContextTransferSerializer(qs, many=True).data)

    def post(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        ser = InterContextTransferSerializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data, status=status.HTTP_201_CREATED)


class FinanceAnalysisListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        qs = FinanceAnalysis.objects.filter(user=request.user).select_related("context")

        kind = request.query_params.get("kind")
        if kind:
            qs = qs.filter(kind=kind)

        days_param = request.query_params.get("days")
        try:
            days = int(days_param) if days_param else 30
        except ValueError:
            days = 30
        cutoff = date.today() - timedelta(days=max(1, min(days, 120)))
        qs = qs.filter(period_start__gte=cutoff)

        qs = qs.order_by("-period_start", "kind")
        return Response(FinanceAnalysisSerializer(qs, many=True).data)


class FinanceAnalysisRetryView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request, pk: int) -> Response:
        if not _check_pin(request):
            return Response({"detail": "Finance locked."}, status=status.HTTP_403_FORBIDDEN)

        analysis = FinanceAnalysis.objects.filter(pk=pk, user=request.user).first()
        if not analysis:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        if analysis.status == FinanceAnalysisStatus.OK:
            return Response(
                {
                    "detail": "Already complete.",
                    "analysis": FinanceAnalysisSerializer(analysis).data,
                }
            )

        from finance.tasks import retry_analysis

        retry_analysis.delay(analysis.pk)

        analysis.status = FinanceAnalysisStatus.PENDING
        analysis.save(update_fields=["status"])
        return Response(
            {"detail": "Retry queued.", "analysis": FinanceAnalysisSerializer(analysis).data}
        )
