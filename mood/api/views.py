from datetime import timedelta

from django.db.models import Avg, Count
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from mood.models import Mood

from .serializers import MoodSerializer


class MoodListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = MoodSerializer

    def get_queryset(self):
        return Mood.objects.filter(user=self.request.user).select_related(
            "context", "focus_session", "transaction", "meeting", "task"
        )


class MoodTimelineView(APIView):
    """
    Returns recent moods ordered by captured_at for the metrics card timeline.
    Default window: 7 days.
    """

    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Mood"],
        parameters=[
            OpenApiParameter("days", int, description="Lookback window in days. Default 7.")
        ],
        responses={200: MoodSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        days = int(request.query_params.get("days", 7))
        since = timezone.now() - timedelta(days=days)
        qs = Mood.objects.filter(
            user=request.user,
            captured_at__gte=since,
        ).order_by("captured_at")
        return Response(MoodSerializer(qs, many=True).data)


class MoodAggregatesView(APIView):
    """
    Returns per-day averages and by-source breakdowns for the redesigned MoodPatternCard.
    """

    permission_classes = [IsAuthenticated]

    @extend_schema(tags=["Mood"])
    def get(self, request: Request) -> Response:
        days = int(request.query_params.get("days", 7))
        since = timezone.now() - timedelta(days=days)
        qs = Mood.objects.filter(user=request.user, captured_at__gte=since)

        # Per-day averages
        from django.db.models.functions import TruncDate

        daily = list(
            qs.annotate(date=TruncDate("captured_at"))
            .values("date")
            .annotate(avg_score=Avg("score"), avg_energy=Avg("energy"), count=Count("id"))
            .order_by("date")
        )

        # By source (standalone, focus session, spend, meeting)
        def source_avg(role_val):
            agg = qs.filter(role=role_val).aggregate(avg_score=Avg("score"), count=Count("id"))
            return {
                "source": role_val,
                "avg_score": round(agg["avg_score"], 2) if agg["avg_score"] else None,
                "count": agg["count"],
            }

        by_source = [
            source_avg("standalone"),
            source_avg("during"),
            source_avg("spend"),
            source_avg("post"),
        ]

        # Top labels by frequency
        from collections import Counter

        label_counts: Counter = Counter()
        for mood in qs.only("labels"):
            label_counts.update(mood.labels)
        top_labels = [
            {"label": label, "count": count} for label, count in label_counts.most_common(5)
        ]

        return Response(
            {
                "daily_mood": [
                    {
                        "date": row["date"],
                        "avg_score": round(row["avg_score"], 2)
                        if row["avg_score"] is not None
                        else None,
                        "count": row["count"],
                    }
                    for row in daily
                ],
                "daily_energy": [
                    {
                        "date": row["date"],
                        "avg_energy": round(row["avg_energy"], 2)
                        if row["avg_energy"] is not None
                        else None,
                        "count": row["count"],
                    }
                    for row in daily
                ],
                "by_source": by_source,
                "top_labels": top_labels,
            }
        )
