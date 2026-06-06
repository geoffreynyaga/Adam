from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.models import JobContext
from finance.models import FinanceCycle
from finance.services import capture_batch, capture_preview, capture_save
from finance.services import cycle as cycle_service
from finance.services.capture import (
    default_job_context_slug,
    parse_finance_capture,
)
from intelligence.models import AIInteraction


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

        parse_result = parse_finance_capture(
            user=request.user,
            raw=raw,
            job_context_slug=job_context_slug,
            cycle=cycle,
            source=str(data.get("source") or "web"),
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

        payload, status_code = capture_save.save_finance_tool_output(
            request=request,
            raw=raw,
            claude_output=parse_result.transaction_calls[0],
            mood_tool_calls=parse_result.mood_calls,
            cycle=cycle,
            job_context_slug=job_context_slug,
            source=str(data.get("source") or "web"),
        )
        return Response(payload, status=status_code)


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

        parse_result = parse_finance_capture(
            user=request.user,
            raw=raw,
            job_context_slug=job_context_slug,
            cycle=cycle,
            source="web",
        )
        if parse_result.error:
            return Response({"error": parse_result.error}, status=422)

        payload, status_code = capture_preview.build_finance_preview_item(
            user=request.user,
            raw=raw,
            claude_output=parse_result.transaction_calls[0],
            mood_output=parse_result.mood_calls[0] if parse_result.mood_calls else None,
            cycle=cycle,
            job_context_slug=job_context_slug,
        )
        return Response(payload, status=status_code)


class TransactionCaptureBatchView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["Finance"], summary="Capture multiple finance transactions with Claude")
    def post(self, request):
        data = request.data
        raw = str(data.get("raw", "")).strip()
        if not raw:
            return Response({"error": "raw text is required"}, status=400)

        source = str(data.get("source") or ("voice" if data.get("is_voice") else "web"))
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

        if capture_batch.is_bulk_capture(raw):
            payload = capture_batch.queue_bulk_for_review(
                user=request.user,
                raw=raw,
                source=source,
            )
            return Response(payload)

        parse_result = parse_finance_capture(
            user=request.user,
            raw=raw,
            job_context_slug=job_context_slug,
            cycle=cycle,
            allow_multiple=True,
            source=source,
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

        payload = capture_batch.process_finance_batch_capture(
            request=request,
            raw=raw,
            transaction_calls=parse_result.transaction_calls,
            mood_calls=parse_result.mood_calls,
            cycle=cycle,
            job_context_slug=job_context_slug,
            source=source,
        )
        return Response(payload)


class TransactionCaptureConfirmView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["Finance"], summary="Save a previewed finance capture after user review")
    def post(self, request):
        data = request.data

        cycle = cycle_service.current_cycle(request.user)
        if not cycle:
            cycle = cycle_service.open_cycle(request.user)

        payload, status_code = capture_save.save_confirmed_finance_capture(
            request=request,
            data=data,
            cycle=cycle,
        )
        return Response(payload, status=status_code)
