from django.db.models import Sum
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from focus.models import Distraction, FocusSession
from tasks.models import Task

from .serializers import (
    DistractionSerializer,
    FocusSessionEndSerializer,
    FocusSessionPatchNotesSerializer,
    FocusSessionSerializer,
    RemainingMinutesSerializer,
)


class FocusSessionListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = FocusSessionSerializer

    def get_queryset(self):
        return FocusSession.objects.filter(user=self.request.user).prefetch_related('distractions')


class FocusSessionEndView(APIView):
    """Mark a running session as completed or ended_early."""
    permission_classes = [IsAuthenticated]

    def post(self, request: Request, pk: int) -> Response:
        try:
            session = FocusSession.objects.get(pk=pk, user=request.user)
        except FocusSession.DoesNotExist:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        serializer = FocusSessionEndSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        session.status = serializer.validated_data['status']
        session.elapsed_seconds = serializer.validated_data['elapsed_seconds']
        session.ended_at = timezone.now()
        if serializer.validated_data.get('notes'):
            session.notes = serializer.validated_data['notes']
        session.save(update_fields=['status', 'elapsed_seconds', 'ended_at', 'notes'])

        return Response(FocusSessionSerializer(session).data)


class DistractionCreateView(APIView):
    """Log a distraction event against a running session."""
    permission_classes = [IsAuthenticated]

    def post(self, request: Request, pk: int) -> Response:
        try:
            session = FocusSession.objects.get(pk=pk, user=request.user)
        except FocusSession.DoesNotExist:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        serializer = DistractionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(session=session)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class RemainingMinutesView(APIView):
    """
    Compute how many minutes remain in the task's focus budget.

    Prior completed/ended-early sessions on the same task are subtracted from
    task.estimated_minutes. Minimum returned is 5 (a 0-minute session is meaningless).
    See locked decision 5 in opus-mood.md.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Focus'],
        parameters=[OpenApiParameter('task', int, required=True)],
        responses={200: RemainingMinutesSerializer},
    )
    def get(self, request: Request) -> Response:
        task_id = request.query_params.get('task')
        if not task_id:
            return Response({'detail': 'task query param required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            task = Task.objects.get(pk=task_id, created_by=request.user)
        except Task.DoesNotExist:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        prior = FocusSession.objects.filter(
            task=task,
            user=request.user,
            status__in=[FocusSession.Status.COMPLETED, FocusSession.Status.ENDED_EARLY],
        ).aggregate(total=Sum('elapsed_seconds'))

        prior_seconds = prior['total'] or 0
        prior_minutes = prior_seconds // 60
        prior_count = FocusSession.objects.filter(
            task=task,
            user=request.user,
            status__in=[FocusSession.Status.COMPLETED, FocusSession.Status.ENDED_EARLY],
        ).count()

        remaining = max(5, (task.estimated_minutes or 25) - prior_minutes)

        return Response({
            'remaining_minutes': remaining,
            'prior_elapsed_seconds': prior_seconds,
            'prior_session_count': prior_count,
        })


class FocusSessionPatchNotesView(APIView):
    """Update notes on a session without ending it. Called on textarea blur mid-session."""
    permission_classes = [IsAuthenticated]

    def patch(self, request: Request, pk: int) -> Response:
        try:
            session = FocusSession.objects.get(pk=pk, user=request.user)
        except FocusSession.DoesNotExist:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)

        serializer = FocusSessionPatchNotesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        session.notes = serializer.validated_data['notes']
        session.save(update_fields=['notes'])
        return Response({'notes': session.notes})
