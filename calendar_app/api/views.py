import hashlib

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from calendar_app.models import CalendarEvent, CalendarFeed, CalendarImportBatch
from calendar_app.services import process_ics_upload

from .serializers import (
    CalendarEventDetailSerializer,
    CalendarEventListSerializer,
    CalendarFeedSerializer,
    CalendarImportBatchSerializer,
)


# ─── Feeds ────────────────────────────────────────────────────────────────────

class FeedListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Calendar'],
        summary='List calendar feeds',
        responses={200: CalendarFeedSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        qs = CalendarFeed.objects.filter(user=request.user).order_by('name')
        return Response(CalendarFeedSerializer(qs, many=True).data)


class FeedCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Calendar'],
        summary='Create a calendar feed',
        request=CalendarFeedSerializer,
        responses={201: CalendarFeedSerializer},
    )
    def post(self, request: Request) -> Response:
        serializer = CalendarFeedSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(user=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(tags=['Calendar'])
class FeedDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = CalendarFeedSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return CalendarFeed.objects.filter(user=self.request.user)


# ─── ICS Import ───────────────────────────────────────────────────────────────

class ImportView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser]

    @extend_schema(
        tags=['Calendar'],
        summary='Import an ICS file into a feed',
        description=(
            'Upload a `.ics` file. Events are upserted by '
            '`feed + ical_uid + recurrence_id`. Returns the import batch record.'
        ),
        responses={201: CalendarImportBatchSerializer},
    )
    def post(self, request: Request, pk: int) -> Response:
        feed = _get_feed_or_404(request, pk)

        ics_file = request.data.get('file')
        if not ics_file:
            return Response({'detail': 'No file uploaded. Send as multipart field "file".'}, status=status.HTTP_400_BAD_REQUEST)

        raw = ics_file.read()
        sha256 = hashlib.sha256(raw).hexdigest()
        ics_file.seek(0)

        batch = CalendarImportBatch.objects.create(
            feed=feed,
            uploaded_file=ics_file,
            uploaded_file_name=ics_file.name,
            uploaded_file_size_bytes=len(raw),
            uploaded_file_sha256=sha256,
        )

        process_ics_upload(batch)
        batch.refresh_from_db()

        return Response(CalendarImportBatchSerializer(batch).data, status=status.HTTP_201_CREATED)


class BatchListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Calendar'],
        summary='List import batches for a feed',
        responses={200: CalendarImportBatchSerializer(many=True)},
    )
    def get(self, request: Request, pk: int) -> Response:
        feed = _get_feed_or_404(request, pk)
        qs = CalendarImportBatch.objects.filter(feed=feed).order_by('-started_at')[:50]
        return Response(CalendarImportBatchSerializer(qs, many=True).data)


# ─── Events ───────────────────────────────────────────────────────────────────

class EventListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Calendar'],
        summary='List calendar events',
        parameters=[
            OpenApiParameter('start', str, description='ISO date — inclusive lower bound on starts_at'),
            OpenApiParameter('end', str, description='ISO date — exclusive upper bound on starts_at'),
            OpenApiParameter('feed', int, description='Filter by feed id'),
            OpenApiParameter('include_cancelled', bool, description='Include cancelled events (default false)'),
        ],
        responses={200: CalendarEventListSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        qs = CalendarEvent.objects.filter(user=request.user).select_related('job_context')

        start = request.query_params.get('start')
        end = request.query_params.get('end')
        feed_id = request.query_params.get('feed')
        include_cancelled = request.query_params.get('include_cancelled', 'false').lower() == 'true'

        if start:
            qs = qs.filter(starts_at__gte=start)
        if end:
            qs = qs.filter(starts_at__lt=end)
        if feed_id:
            qs = qs.filter(feed_id=feed_id)
        if not include_cancelled:
            qs = qs.filter(is_cancelled=False)

        return Response(CalendarEventListSerializer(qs, many=True).data)


@extend_schema(tags=['Calendar'])
class EventDetailView(generics.RetrieveUpdateAPIView):
    """
    GET: full event detail.
    PATCH: update linked_task or job_context.
    """

    permission_classes = [IsAuthenticated]

    def get_serializer_class(self):
        if self.request.method in ('PUT', 'PATCH'):
            return CalendarEventDetailSerializer
        return CalendarEventDetailSerializer

    def get_queryset(self):
        return CalendarEvent.objects.filter(user=self.request.user).select_related(
            'job_context', 'linked_task', 'feed'
        )

    def partial_update(self, request, *args, **kwargs):
        kwargs['partial'] = True
        return self.update(request, *args, **kwargs)


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _get_feed_or_404(request: Request, pk: int) -> CalendarFeed:
    from django.http import Http404
    try:
        return CalendarFeed.objects.get(pk=pk, user=request.user)
    except CalendarFeed.DoesNotExist:
        raise Http404
