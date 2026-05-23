"""
GET /api/intelligence/briefing/today/

Returns the most recent DailyBriefing for the authenticated user.
If no briefing exists for today, returns the most recent one from any date.
Returns 204 if no briefing has ever been generated.
"""

from drf_spectacular.utils import extend_schema
from rest_framework import generics
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from intelligence.api.serializers import DailyBriefingSerializer
from intelligence.models import DailyBriefing


class BriefingPagination(PageNumberPagination):
    page_size = 14
    page_size_query_param = "page_size"
    max_page_size = 100


class TodayBriefingView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Intelligence"],
        summary="Get the most recent daily briefing",
        description=(
            "Returns the latest DailyBriefing for the authenticated user. "
            "Prefers today's briefing but falls back to the most recent one. "
            "Returns 204 if no briefing has ever been generated."
        ),
    )
    def get(self, request):
        briefing = DailyBriefing.objects.filter(user=request.user).order_by("-report_date").first()
        if not briefing:
            return Response(status=204)
        return Response(
            {
                "summary": briefing.summary,
                "status": briefing.status,
                "report_date": briefing.report_date.isoformat(),
                "created_at": briefing.created_at.isoformat(),
                "mood_summary": briefing.mood_summary,
            }
        )


class BriefingListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = DailyBriefingSerializer
    pagination_class = BriefingPagination

    def get_queryset(self):
        return DailyBriefing.objects.filter(user=self.request.user).order_by(
            "-report_date", "-created_at"
        )
