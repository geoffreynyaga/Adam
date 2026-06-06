from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api.serializers import CoreSettingsSerializer, JobContextSerializer
from core.models import JobContext


class JobContextListAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = JobContext.objects.all()
        serializer = JobContextSerializer(qs, many=True)
        return Response(serializer.data)


class CoreSettingsAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(self._serialize(request.user))

    def patch(self, request):
        serializer = CoreSettingsSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        if "default_job_context" in serializer.validated_data:
            request.user.default_job_context = serializer.validated_data["default_job_context"]
            request.user.save(update_fields=["default_job_context"])

        request.user.refresh_from_db()
        return Response(self._serialize(request.user))

    @staticmethod
    def _serialize(user):
        ctx = user.default_job_context
        return {
            "default_job_context_id": ctx.id if ctx else None,
            "default_job_context_slug": ctx.slug if ctx else None,
            "default_job_context_name": ctx.name if ctx else None,
        }
