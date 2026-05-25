import logging
from pathlib import Path

import anthropic
from decouple import config
from django.conf import settings
from django.db.models import Sum
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from focus.models import Distraction, FocusSession
from intelligence.tools import FOCUS_REVIEW_TOOLS
from mood.models import Mood
from tasks.models import Task

from .serializers import (
    DistractionSerializer,
    FocusSessionEndSerializer,
    FocusSessionPatchNotesSerializer,
    FocusSessionSerializer,
    ParseSessionTextSerializer,
    RemainingMinutesSerializer,
)

logger = logging.getLogger(__name__)


class FocusSessionListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = FocusSessionSerializer

    def get_queryset(self):
        return FocusSession.objects.filter(user=self.request.user).prefetch_related("distractions")


class FocusSessionEndView(APIView):
    """Mark a running session as completed or ended_early."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request, pk: int) -> Response:
        try:
            session = FocusSession.objects.get(pk=pk, user=request.user)
        except FocusSession.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        serializer = FocusSessionEndSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        session.status = serializer.validated_data["status"]
        session.elapsed_seconds = serializer.validated_data["elapsed_seconds"]
        session.ended_at = timezone.now()
        if serializer.validated_data.get("notes"):
            session.notes = serializer.validated_data["notes"]
        session.save(update_fields=["status", "elapsed_seconds", "ended_at", "notes"])

        return Response(FocusSessionSerializer(session).data)


class DistractionCreateView(APIView):
    """Log a distraction event against a running session."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request, pk: int) -> Response:
        try:
            session = FocusSession.objects.get(pk=pk, user=request.user)
        except FocusSession.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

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
        tags=["Focus"],
        parameters=[OpenApiParameter("task", int, required=True)],
        responses={200: RemainingMinutesSerializer},
    )
    def get(self, request: Request) -> Response:
        task_id = request.query_params.get("task")
        if not task_id:
            return Response(
                {"detail": "task query param required."}, status=status.HTTP_400_BAD_REQUEST
            )

        try:
            task = Task.objects.get(pk=task_id, created_by=request.user)
        except Task.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        prior = FocusSession.objects.filter(
            task=task,
            user=request.user,
            status__in=[FocusSession.Status.COMPLETED, FocusSession.Status.ENDED_EARLY],
        ).aggregate(total=Sum("elapsed_seconds"))

        prior_seconds = prior["total"] or 0
        prior_minutes = prior_seconds // 60
        prior_count = FocusSession.objects.filter(
            task=task,
            user=request.user,
            status__in=[FocusSession.Status.COMPLETED, FocusSession.Status.ENDED_EARLY],
        ).count()

        remaining = max(5, (task.estimated_minutes or 25) - prior_minutes)

        return Response(
            {
                "remaining_minutes": remaining,
                "prior_elapsed_seconds": prior_seconds,
                "prior_session_count": prior_count,
            }
        )


class FocusSessionPatchNotesView(APIView):
    """Update notes on a session without ending it. Called on textarea blur mid-session."""

    permission_classes = [IsAuthenticated]

    def patch(self, request: Request, pk: int) -> Response:
        try:
            session = FocusSession.objects.get(pk=pk, user=request.user)
        except FocusSession.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        serializer = FocusSessionPatchNotesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        session.notes = serializer.validated_data["notes"]
        session.save(update_fields=["notes"])
        return Response({"notes": session.notes})


class ParseSessionTextView(APIView):
    """
    Parse free-text from a focus session into structured events via claude-sonnet-4-6.

    Explicit opt-in only - never called automatically. Returns a list of actions
    describing what was created: distraction rows, mood rows, and/or notes appended.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request: Request, pk: int) -> Response:
        try:
            session = FocusSession.objects.select_related("task", "meeting").get(
                pk=pk, user=request.user
            )
        except FocusSession.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        serializer = ParseSessionTextSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        text: str = serializer.validated_data["text"]
        elapsed_seconds: int = serializer.validated_data["elapsed_seconds"]

        skill_path = Path(settings.MEDIA_ROOT) / "skills" / "focus_review.md"
        try:
            skill_text = skill_path.read_text()
        except FileNotFoundError:
            logger.error("focus.parse_text: focus_review.md skill not found at %s", skill_path)
            return Response(
                {"detail": "focus_review skill not found."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        session_label = (
            session.task.title
            if session.task_id
            else ("meeting session" if session.meeting_id else "free session")
        )
        system_text = (
            skill_text
            + "\n\n## Session Context\n\n"
            + f"Session: {session_label}\n"
            + f"session_started_at: {session.started_at.isoformat()}\n"
            + f"elapsed_seconds: {elapsed_seconds}\n"
        )

        if config("IS_CLAUDE_TESTING", default=False, cast=bool):
            session.notes = (session.notes + "\n" + text).strip() if session.notes else text
            session.save(update_fields=["notes"])
            return Response({"actions": [{"type": "notes", "appended": text}]})

        try:
            client = anthropic.Anthropic(api_key=config("ANTHROPIC_API_KEY"))
            message = client.messages.create(
                model="claude-sonnet-4-6",
                max_tokens=1024,
                system=system_text,
                tools=FOCUS_REVIEW_TOOLS,  # type: ignore[arg-type]
                messages=[{"role": "user", "content": text}],
            )
        except anthropic.AnthropicError as exc:
            logger.error("focus.parse_text: Anthropic error %s", exc)
            return Response(
                {"detail": "AI service error."}, status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        actions = []
        notes_to_append = []

        for block in message.content:
            if getattr(block, "type", None) != "tool_use":
                continue

            inp = block.input

            if block.name == "create_distraction":
                distraction = Distraction.objects.create(
                    session=session,
                    type=inp.get("type", "other"),
                    at_seconds=inp.get("at_seconds", elapsed_seconds),
                    note=str(inp.get("note", ""))[:200],
                )
                actions.append(
                    {"type": "distraction", "id": distraction.pk, "kind": distraction.type}
                )

            elif block.name == "create_mood":
                mood = Mood.objects.create(
                    user=request.user,
                    captured_at=timezone.now(),
                    score=inp.get("score"),
                    energy=inp.get("energy"),
                    labels=inp.get("labels", []),
                    note=inp.get("note", ""),
                    role=inp.get("role", Mood.Role.DURING),
                    source_kind=Mood.SourceKind.FOCUS_SESSION_UI,
                    focus_session=session,
                )
                actions.append({"type": "mood", "id": mood.pk, "labels": mood.labels})

            elif block.name == "update_session_notes":
                append_text = inp.get("append", "")
                notes_to_append.append(append_text)
                actions.append({"type": "notes", "appended": append_text})

        if notes_to_append:
            combined = "\n".join(notes_to_append)
            session.notes = (session.notes + "\n" + combined).strip() if session.notes else combined
            session.save(update_fields=["notes"])

        return Response({"actions": actions})
