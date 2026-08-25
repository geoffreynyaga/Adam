import logging
from datetime import date as date_cls
from datetime import timedelta
from pathlib import PurePosixPath

from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from calendar_app.models import (
    CalendarSettings,
    Meeting,
    MeetingSuggestion,
    StagedCalendarEvent,
    SuggestionStatus,
)
from core.notes import (
    loose_meeting_path,
    one_on_one_path,
    prepend_note,
    project_prefix,
    recurring_meeting_path,
    rename_note,
)
from people.models import Contact

from .serializers import (
    CalendarSettingsSerializer,
    MeetingAddNotesSerializer,
    MeetingDetailSerializer,
    MeetingListSerializer,
    MeetingNotesSerializer,
    MeetingRenameNotesSerializer,
    MeetingSettingsSerializer,
    MeetingSuggestionSerializer,
    MeetingSyncRequestSerializer,
    StagedCalendarEventAttendeesSerializer,
    StagedCalendarEventListSerializer,
    StagedCalendarEventSyncSerializer,
    StagedEventAcceptSerializer,
)

logger = logging.getLogger(__name__)


class StagedCalendarEventSyncView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="Bulk upsert device meetings",
        request=MeetingSyncRequestSerializer,
        responses={200: StagedCalendarEventSyncSerializer(many=True)},
    )
    def post(self, request: Request) -> Response:
        serializer = MeetingSyncRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        synced = []
        with transaction.atomic():
            for item in serializer.validated_data["meetings"]:
                staged_event, _created = StagedCalendarEvent.objects.update_or_create(
                    user=request.user,
                    device_event_id=item["device_event_id"],
                    defaults={
                        "device_calendar_id": item.get("device_calendar_id", ""),
                        "device_calendar_title": item.get("device_calendar_title", ""),
                        "title": item["title"],
                        "starts_at": item["starts_at"],
                        "ends_at": item["ends_at"],
                        "starts_on_date": item["starts_at"].date(),
                        "location": item.get("location", ""),
                        "organizer_email": item.get("organizer_email", ""),
                        "attendees_json": item.get("attendees_json", []),
                        "meeting_url": item.get("meeting_url", ""),
                        "recurrence_series_id": item.get("recurrence_series_id", ""),
                        "is_cancelled": item.get("is_cancelled", False),
                    },
                )
                synced.append(staged_event)

        synced_ids = [event.id for event in synced]
        synced_qs = StagedCalendarEvent.objects.filter(pk__in=synced_ids).select_related(
            "confirmed_meeting"
        )
        return Response(
            StagedCalendarEventSyncSerializer(
                synced_qs,
                many=True,
                context={"request": request},
            ).data
        )


class StagedCalendarEventListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="List staged (device-synced) calendar events",
        parameters=[
            OpenApiParameter("start", str, description="ISO date/datetime inclusive lower bound"),
            OpenApiParameter("end", str, description="ISO date/datetime exclusive upper bound"),
            OpenApiParameter(
                "include_cancelled", bool, description="Include cancelled events (default false)"
            ),
            OpenApiParameter("device_calendar_id", str, description="Filter by device calendar"),
        ],
        responses={200: StagedCalendarEventListSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        qs = StagedCalendarEvent.objects.filter(user=request.user).select_related(
            "confirmed_meeting"
        )

        start = request.query_params.get("start")
        end = request.query_params.get("end")
        include_cancelled = request.query_params.get("include_cancelled", "false").lower() == "true"
        device_calendar_id = request.query_params.get("device_calendar_id", "").strip()

        if start:
            qs = qs.filter(starts_at__gte=start)
        if end:
            qs = qs.filter(starts_at__lt=end)
        if not include_cancelled:
            qs = qs.filter(is_cancelled=False)
        if device_calendar_id:
            qs = qs.filter(device_calendar_id=device_calendar_id)

        return Response(StagedCalendarEventListSerializer(qs, many=True).data)


class StagedCalendarEventAttendeesView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="Update attendees on a staged calendar event",
        request=StagedCalendarEventAttendeesSerializer,
        responses={200: StagedCalendarEventListSerializer},
    )
    def patch(self, request: Request, pk: int) -> Response:
        staged_event = _get_staged_event_or_404(request, pk)
        serializer = StagedCalendarEventAttendeesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        staged_event.attendees_json = serializer.validated_data["attendees_json"]
        staged_event.save(update_fields=["attendees_json", "updated_at"])

        staged_event.refresh_from_db()
        qs = StagedCalendarEvent.objects.filter(pk=staged_event.pk).select_related(
            "confirmed_meeting"
        )
        return Response(StagedCalendarEventListSerializer(qs.first()).data)


class CalendarSettingsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="Get calendar settings",
        responses={200: CalendarSettingsSerializer},
    )
    def get(self, request: Request) -> Response:
        cfg, _ = CalendarSettings.objects.select_related("default_job_context").get_or_create(
            user=request.user
        )
        return Response(self._serialize(cfg, request.user))

    @extend_schema(
        tags=["Calendar"],
        summary="Update calendar settings",
        request=CalendarSettingsSerializer,
        responses={200: CalendarSettingsSerializer},
    )
    def patch(self, request: Request) -> Response:
        cfg, _ = CalendarSettings.objects.get_or_create(user=request.user)
        ser = CalendarSettingsSerializer(cfg, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        default_calendar_id = ser.validated_data.get("default_device_calendar_id")
        if (
            default_calendar_id
            and not StagedCalendarEvent.objects.filter(
                user=request.user,
                device_calendar_id=default_calendar_id,
            ).exists()
        ):
            return Response(
                {"default_device_calendar_id": ["Select a calendar synced from your device."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ser.save()
        cfg.refresh_from_db()
        cfg = CalendarSettings.objects.select_related("default_job_context").get(pk=cfg.pk)
        return Response(self._serialize(cfg, request.user))

    @staticmethod
    def _serialize(cfg: CalendarSettings, user) -> dict:
        ctx = cfg.default_job_context
        available_by_id: dict[str, str] = {}
        calendar_rows = (
            StagedCalendarEvent.objects.filter(user=user)
            .exclude(device_calendar_id="")
            .values_list("device_calendar_id", "device_calendar_title")
            .order_by("device_calendar_title", "device_calendar_id")
        )
        for calendar_id, calendar_title in calendar_rows:
            available_by_id[calendar_id] = calendar_title or calendar_id
        return {
            "default_job_context_id": ctx.id if ctx else None,
            "default_job_context_slug": ctx.slug if ctx else None,
            "default_job_context_name": ctx.name if ctx else None,
            "default_device_calendar_id": cfg.default_device_calendar_id or None,
            "available_calendars": [
                {"id": calendar_id, "title": title}
                for calendar_id, title in available_by_id.items()
            ],
        }


class MeetingListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="List synced meetings",
        parameters=[
            OpenApiParameter("start", str, description="ISO date/datetime inclusive lower bound"),
            OpenApiParameter("end", str, description="ISO date/datetime exclusive upper bound"),
            OpenApiParameter(
                "include_cancelled", bool, description="Include cancelled meetings (default false)"
            ),
            OpenApiParameter("device_calendar_id", str, description="Filter by device calendar"),
        ],
        responses={200: MeetingListSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        qs = Meeting.objects.filter(user=request.user).select_related(
            "job_context", "project", "linked_task"
        )

        start = request.query_params.get("start")
        end = request.query_params.get("end")
        include_cancelled = request.query_params.get("include_cancelled", "false").lower() == "true"
        search = request.query_params.get("search", "").strip()
        device_calendar_id = request.query_params.get("device_calendar_id", "").strip()

        if start:
            qs = qs.filter(starts_at__gte=start)
        if end:
            qs = qs.filter(starts_at__lt=end)
        if not include_cancelled:
            qs = qs.filter(is_cancelled=False)
        if search:
            qs = qs.filter(title__icontains=search)
        if device_calendar_id:
            qs = qs.filter(device_calendar_id=device_calendar_id)

        qs = qs.order_by("-starts_at")
        if search and not start and not end:
            qs = qs[:20]
        return Response(MeetingListSerializer(qs, many=True).data)


@extend_schema(tags=["Calendar"])
class MeetingDetailView(generics.RetrieveAPIView):
    serializer_class = MeetingDetailSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Meeting.objects.filter(user=self.request.user).select_related(
            "job_context", "project", "linked_task", "focus_session"
        )


class MeetingSettingsView(APIView):
    """
    PATCH /api/calendar/meetings/<pk>/settings/

    Updates a confirmed meeting's job context and meeting-type flags
    (is_one_on_one, is_recurring) without going through the notes-save flow.
    Only the fields present in the request body are changed.
    """

    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="Update a meeting's job context and type flags",
        request=MeetingSettingsSerializer,
        responses={200: MeetingDetailSerializer},
    )
    def patch(self, request: Request, pk: int) -> Response:
        from django.http import Http404

        try:
            meeting = Meeting.objects.select_related(
                "user", "job_context", "project", "linked_task"
            ).get(pk=pk, user=request.user)
        except Meeting.DoesNotExist:
            raise Http404 from None

        serializer = MeetingSettingsSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        update_fields: list[str] = []
        if "job_context" in data:
            meeting.job_context = data["job_context"]
            update_fields.append("job_context")
        if "is_one_on_one" in data:
            meeting.is_one_on_one = data["is_one_on_one"]
            update_fields.append("is_one_on_one")
        if "is_recurring" in data:
            meeting.is_recurring = data["is_recurring"]
            update_fields.append("is_recurring")
        if "is_done" in data:
            meeting.is_done = data["is_done"]
            update_fields.append("is_done")

        if update_fields:
            update_fields.append("updated_at")
            meeting.save(update_fields=update_fields)
            _sync_meeting_contacts_and_interactions(request.user, meeting)

        meeting = Meeting.objects.select_related(
            "job_context", "project", "linked_task", "focus_session"
        ).get(pk=meeting.pk)
        return Response(MeetingDetailSerializer(meeting).data)


class MeetingRenameNotesView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="Rename a meeting note file and update all linked meetings",
        request=MeetingRenameNotesSerializer,
        responses={200: MeetingDetailSerializer},
    )
    def post(self, request: Request, pk: int) -> Response:
        from django.http import Http404

        try:
            meeting = Meeting.objects.select_related(
                "job_context", "project", "linked_task", "focus_session"
            ).get(pk=pk, user=request.user)
        except Meeting.DoesNotExist:
            raise Http404 from None

        serializer = MeetingRenameNotesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        filename = serializer.validated_data["filename"].strip()
        if not filename:
            return Response({"detail": "filename cannot be empty."}, status=400)
        if PurePosixPath(filename).name != filename or filename in {".", ".."}:
            return Response({"detail": "filename must not include a folder path."}, status=400)
        if not filename.lower().endswith(".md"):
            filename = f"{filename}.md"

        source_path = meeting.notes_file_path
        if not source_path:
            return Response({"detail": "Meeting has no linked notes file."}, status=400)

        destination_path = str(PurePosixPath(source_path).with_name(filename))
        try:
            rename_note(source_path, destination_path)
        except FileNotFoundError:
            return Response({"detail": "The linked notes file does not exist."}, status=404)
        except FileExistsError:
            return Response({"detail": "A notes file with that name already exists."}, status=409)

        Meeting.objects.filter(
            user=request.user,
            notes_file_path=source_path,
        ).update(notes_file_path=destination_path, updated_at=timezone.now())

        meeting.refresh_from_db()
        return Response(MeetingDetailSerializer(meeting).data)


class MeetingRecurrenceSuggestionsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="Get past meetings with the same title for recurrence suggestion",
        parameters=[
            OpenApiParameter("title", str, description="Meeting title to search for"),
        ],
        responses={200: MeetingDetailSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        title = request.query_params.get("title", "").strip()
        if not title:
            return Response([], status=status.HTTP_400_BAD_REQUEST)

        # Find past meetings with matching title (case-insensitive)
        qs = (
            Meeting.objects.filter(
                user=request.user,
                title__iexact=title,
                is_cancelled=False,
            )
            .select_related("job_context", "project", "linked_task")
            .order_by("-starts_at")[:5]
        )

        return Response(MeetingDetailSerializer(qs, many=True).data)


class MeetingAttendeesView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="Replace attendees on a confirmed meeting",
        request=StagedCalendarEventAttendeesSerializer,
        responses={200: MeetingDetailSerializer},
    )
    def patch(self, request: Request, pk: int) -> Response:
        from django.http import Http404

        try:
            meeting = Meeting.objects.select_related("user", "job_context", "project").get(
                pk=pk, user=request.user
            )
        except Meeting.DoesNotExist:
            raise Http404 from None

        serializer = StagedCalendarEventAttendeesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        meeting.attendees_json = serializer.validated_data["attendees_json"]
        meeting.save(update_fields=["attendees_json", "updated_at"])
        _sync_meeting_contacts_and_interactions(request.user, meeting)

        meeting.refresh_from_db()
        meeting = Meeting.objects.select_related("user", "job_context", "project").get(
            pk=meeting.pk
        )
        return Response(MeetingDetailSerializer(meeting).data)


class MeetingNotesView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="Prepend notes to a confirmed meeting",
        request=MeetingAddNotesSerializer,
        responses={200: MeetingDetailSerializer},
    )
    def post(self, request: Request, pk: int) -> Response:
        from django.http import Http404

        try:
            meeting = Meeting.objects.select_related(
                "user", "job_context", "project", "linked_task", "linked_task__project"
            ).get(pk=pk, user=request.user)
        except Meeting.DoesNotExist:
            raise Http404 from None

        serializer = MeetingAddNotesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        notes_markdown = serializer.validated_data["notes_markdown"].strip()
        path_override = serializer.validated_data.get("notes_file_path", "").strip()

        if not notes_markdown:
            return Response(
                {"detail": "notes_markdown cannot be empty."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if path_override:
            resolved_path = path_override
        elif meeting.notes_file_path:
            resolved_path = meeting.notes_file_path
        else:
            effective_context = _get_effective_job_context(meeting)
            if effective_context:
                meeting.job_context = effective_context
                try:
                    resolved_path = _resolve_confirmed_path(meeting)
                except ValueError as exc:
                    return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
            else:
                return Response(
                    {"detail": "Meeting has no notes path and no context to derive one from."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        note_block = _format_note_block(meeting, notes_markdown)
        prepend_note(resolved_path, note_block)

        meeting.notes_file_path = resolved_path
        meeting.notes_saved_at = timezone.now()
        update_fields = ["notes_file_path", "notes_saved_at", "updated_at"]
        if meeting.job_context_id:
            update_fields.append("job_context")
        meeting.save(update_fields=update_fields)

        _sync_meeting_contacts_and_interactions(request.user, meeting, notes_markdown)
        _enqueue_meeting_note_agents(meeting.pk)

        return Response(MeetingDetailSerializer(meeting).data)


class StagedCalendarEventNotesView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="Save pasted meeting notes to the resolved notes file",
        request=MeetingNotesSerializer,
        responses={200: MeetingDetailSerializer},
    )
    def post(self, request: Request, pk: int) -> Response:
        staged_event = _get_staged_event_or_404(request, pk)
        serializer = MeetingNotesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        prior = _find_matching_meeting(request.user, staged_event)
        job_context = serializer.validated_data.get("job_context")
        if job_context is None and prior:
            job_context = prior.job_context
        if job_context is None:
            settings = (
                CalendarSettings.objects.select_related("default_job_context")
                .filter(user=request.user)
                .first()
            )
            job_context = settings.default_job_context if settings else None
        if job_context is None:
            return Response(
                {"detail": "Choose a job context before saving notes."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        project = serializer.validated_data.get("project")
        is_one_on_one = serializer.validated_data.get(
            "is_one_on_one",
            prior.is_one_on_one if prior else False,
        )
        is_recurring = serializer.validated_data.get(
            "is_recurring",
            prior.is_recurring if prior else False,
        )
        notes_markdown = serializer.validated_data["notes_markdown"].strip()
        path_override = serializer.validated_data.get("notes_file_path", "").strip()

        if not notes_markdown:
            return Response(
                {"detail": "notes_markdown cannot be empty."}, status=status.HTTP_400_BAD_REQUEST
            )

        if path_override:
            resolved_path = path_override
        else:
            try:
                resolved_path = _resolve_notes_path(
                    request.user,
                    staged_event,
                    job_context=job_context,
                    project=project,
                    is_one_on_one=is_one_on_one,
                    is_recurring=is_recurring,
                )
            except ValueError as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        meeting, _created = Meeting.objects.update_or_create(
            source_event=staged_event,
            defaults={
                "user": request.user,
                "device_event_id": staged_event.device_event_id,
                "device_calendar_id": staged_event.device_calendar_id,
                "device_calendar_title": staged_event.device_calendar_title,
                "title": staged_event.title,
                "starts_at": staged_event.starts_at,
                "ends_at": staged_event.ends_at,
                "starts_on_date": staged_event.starts_on_date,
                "location": staged_event.location,
                "organizer_email": staged_event.organizer_email,
                "attendees_json": staged_event.attendees_json,
                "meeting_url": staged_event.meeting_url,
                "recurrence_series_id": staged_event.recurrence_series_id,
                "job_context": job_context,
                "project": project,
                "is_one_on_one": is_one_on_one,
                "is_recurring": is_recurring,
                "is_cancelled": staged_event.is_cancelled,
            },
        )
        note_block = _format_note_block(meeting, notes_markdown)
        prepend_note(resolved_path, note_block)

        meeting.job_context = job_context
        meeting.project = project
        meeting.is_one_on_one = is_one_on_one
        meeting.is_recurring = is_recurring
        meeting.notes_file_path = resolved_path
        meeting.notes_saved_at = timezone.now()
        meeting.save(
            update_fields=[
                "job_context",
                "project",
                "is_one_on_one",
                "is_recurring",
                "notes_file_path",
                "notes_saved_at",
                "updated_at",
            ]
        )

        _sync_meeting_contacts_and_interactions(request.user, meeting, notes_markdown)
        _enqueue_meeting_note_agents(meeting.pk)

        return Response(MeetingDetailSerializer(meeting).data)


def _get_staged_event_or_404(request: Request, pk: int) -> StagedCalendarEvent:
    from django.http import Http404

    try:
        return StagedCalendarEvent.objects.get(pk=pk, user=request.user)
    except StagedCalendarEvent.DoesNotExist:
        raise Http404 from None


def _find_matching_meeting(user, staged_event: StagedCalendarEvent) -> Meeting | None:
    qs = (
        Meeting.objects.filter(
            user=user,
            title__iexact=staged_event.title,
            is_cancelled=False,
        )
        .exclude(source_event=staged_event)
        .select_related("job_context", "project", "linked_task")
    )
    prior = qs.filter(starts_at__lt=staged_event.starts_at).order_by("-starts_at").first()
    return prior or qs.order_by("-starts_at").first()


def _same_note_strategy(meeting: Meeting, job_context, project, is_one_on_one, is_recurring):
    return (
        meeting.job_context_id == getattr(job_context, "id", None)
        and meeting.project_id == getattr(project, "id", None)
        and meeting.is_one_on_one == is_one_on_one
        and meeting.is_recurring == is_recurring
    )


def _resolve_notes_path(
    user, staged_event, job_context, project, is_one_on_one: bool, is_recurring: bool = False
) -> str:
    # 1. Recurring series by explicit hash ID, provided its note strategy still
    # matches the current toggles.
    if staged_event.recurrence_series_id:
        prior = (
            Meeting.objects.filter(
                user=user,
                recurrence_series_id=staged_event.recurrence_series_id,
            )
            .exclude(notes_file_path="")
            .order_by("-notes_saved_at")
            .first()
        )
        if prior and _same_note_strategy(prior, job_context, project, is_one_on_one, is_recurring):
            return prior.notes_file_path

    # 2. Fuzzy fallback: same title + organizer within 120 days.
    #    Only reuse the prior path when the file type matches what the user wants now:
    #    - if the user has NOT toggled is_recurring, reuse whatever path was there
    #    - if the user HAS toggled is_recurring, only reuse if the prior meeting was
    #      also recurring (so a dated-path chain can't override an explicit intent
    #      to switch to the date-free format)
    else:
        cutoff = timezone.now() - timedelta(days=120)
        qs = Meeting.objects.filter(
            user=user,
            title__iexact=staged_event.title,
            notes_saved_at__isnull=False,
            starts_at__gte=cutoff,
        ).exclude(notes_file_path="")
        if staged_event.organizer_email:
            qs = qs.filter(organizer_email=staged_event.organizer_email)
        recent = qs.order_by("-starts_at").first()
        if recent and _same_note_strategy(
            recent, job_context, project, is_one_on_one, is_recurring
        ):
            return recent.notes_file_path

    # 3. Project tag.
    if project:
        return f"{project_prefix(user, project)}/meetings.md"

    # 4. A recurring 1-on-1 still belongs in the contact's persistent log.
    if is_one_on_one:
        contact = _match_single_contact(user, staged_event, job_context)
        if contact:
            return one_on_one_path(user, contact)

    # 5. Other recurring meetings use a date-free persistent series file.
    if is_recurring:
        return recurring_meeting_path(user, job_context, staged_event.title)

    # 6. Loose default: one dated file per meeting.
    return loose_meeting_path(user, job_context, staged_event.starts_on_date, staged_event.title)


def _get_effective_job_context(meeting: Meeting):
    """
    Derive the effective job context for a meeting.
    Returns the context if explicitly set, or tries to infer from linked_task or project.
    """
    if meeting.job_context:
        return meeting.job_context
    if meeting.linked_task and meeting.linked_task.context:
        return meeting.linked_task.context
    if meeting.project and meeting.project.context:
        return meeting.project.context
    settings = (
        CalendarSettings.objects.select_related("default_job_context")
        .filter(user=meeting.user)
        .first()
    )
    if settings and settings.default_job_context:
        return settings.default_job_context
    return None


def _resolve_confirmed_path(meeting: Meeting) -> str:
    """Derive a notes file path from a confirmed Meeting's own fields."""
    user = meeting.user
    ctx = meeting.job_context
    if meeting.project:
        return f"{project_prefix(user, meeting.project)}/meetings.md"
    if meeting.is_one_on_one:
        contact = _match_single_contact(user, meeting, ctx)
        if contact:
            return one_on_one_path(user, contact)
    if meeting.is_recurring:
        return recurring_meeting_path(user, ctx, meeting.title)
    return loose_meeting_path(user, ctx, meeting.starts_on_date, meeting.title)


def _match_single_contact(user, meeting: Meeting, job_context):
    attendees = meeting.attendees_json or []
    if len(attendees) != 1:
        return None

    attendee = attendees[0]
    email = str(attendee.get("email", "")).strip().lower()
    name = str(attendee.get("name", "")).strip()
    qs = Contact.objects.filter(created_by=user, context=job_context)

    if name:
        matched = qs.filter(full_name__iexact=name).first()
        if matched:
            return matched

    if email:
        matched = qs.filter(email__iexact=email).first()
        if not matched:
            matched = qs.filter(aliases__icontains=email).first()
        if matched:
            return matched

        fallback_name = email.split("@")[0].replace(".", " ").replace("_", " ")
        return qs.filter(full_name__iexact=fallback_name).first()

    return None


def _format_note_block(meeting: Meeting, notes_markdown: str) -> str:
    meeting_day = (
        meeting.starts_on_date.isoformat()
        if isinstance(meeting.starts_on_date, date_cls)
        else str(meeting.starts_on_date)
    )
    title_slug = slugify(meeting.title) or "meeting"
    header = f"## {meeting_day} {meeting.title}\n"
    metadata = f"<!-- adam-meeting:{meeting.pk} {title_slug} -->\n\n"
    attendees = _format_attendee_line(meeting)
    attendees_block = f"**Attendees:** {attendees}\n\n" if attendees else ""
    return f"\n{header}{metadata}{attendees_block}{notes_markdown}\n"


def _format_attendee_line(meeting: Meeting) -> str:
    attendees: list[str] = []
    if meeting.organizer_email:
        attendees.append(f"{meeting.organizer_email} (organizer)")

    for attendee in meeting.attendees_json or []:
        name = str(attendee.get("name") or "").strip()
        email = str(attendee.get("email") or "").strip()
        value = f"{name} <{email}>" if name and email else name or email
        if value and value not in attendees:
            attendees.append(value)

    return ", ".join(attendees)


class StagedEventAcceptView(APIView):
    """
    POST /api/calendar/staged-events/<pk>/accept/

    Accepts a staged event without requiring notes. Creates a Meeting row (if
    none exists for this staged event) and creates or updates the linked
    FocusSession. This is the lightweight accept path; saving notes is
    optional and handled separately via the /notes/ endpoint.

    Optionally accepts copy_settings_from_meeting_id to copy job_context,
    project, linked_task from a past recurring meeting.

    Returns the resulting Meeting detail + focus_session_id + meeting_ended.
    """

    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="Accept a staged event (create Meeting + FocusSession without notes)",
        request=StagedEventAcceptSerializer,
    )
    def post(self, request: Request, pk: int) -> Response:
        from focus.models import FocusSession

        staged_event = _get_staged_event_or_404(request, pk)

        serializer = StagedEventAcceptSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        copy_settings_from_meeting_id = serializer.validated_data.get(
            "copy_settings_from_meeting_id"
        )

        # Explicit copy wins; otherwise inherit the most recent exact-title
        # occurrence so future recurring/1:1 meetings keep their context and file.
        source_meeting = None
        if copy_settings_from_meeting_id:
            try:
                source_meeting = Meeting.objects.select_related(
                    "job_context", "project", "linked_task"
                ).get(pk=copy_settings_from_meeting_id, user=request.user)
            except Meeting.DoesNotExist:
                return Response(
                    {"detail": "Source meeting for copying settings not found."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            source_meeting = _find_matching_meeting(request.user, staged_event)

        with transaction.atomic():
            meeting, _created = Meeting.objects.get_or_create(
                source_event=staged_event,
                defaults={
                    "user": request.user,
                    "device_event_id": staged_event.device_event_id,
                    "device_calendar_id": staged_event.device_calendar_id,
                    "device_calendar_title": staged_event.device_calendar_title,
                    "title": staged_event.title,
                    "starts_at": staged_event.starts_at,
                    "ends_at": staged_event.ends_at,
                    "starts_on_date": staged_event.starts_on_date,
                    "location": staged_event.location,
                    "organizer_email": staged_event.organizer_email,
                    "attendees_json": staged_event.attendees_json,
                    "meeting_url": staged_event.meeting_url,
                    "recurrence_series_id": staged_event.recurrence_series_id,
                    "is_cancelled": staged_event.is_cancelled,
                    "job_context": source_meeting.job_context if source_meeting else None,
                    "project": source_meeting.project if source_meeting else None,
                    "linked_task": source_meeting.linked_task if source_meeting else None,
                    "is_one_on_one": source_meeting.is_one_on_one if source_meeting else False,
                    "is_recurring": source_meeting.is_recurring if source_meeting else False,
                    "notes_file_path": source_meeting.notes_file_path if source_meeting else "",
                },
            )

            now = timezone.now()
            duration_seconds = int((meeting.ends_at - meeting.starts_at).total_seconds())
            planned_minutes = max(1, round(duration_seconds / 60))

            if now >= meeting.ends_at:
                session_status = FocusSession.Status.COMPLETED
                elapsed_seconds = duration_seconds
                ended_at = meeting.ends_at
            else:
                session_status = FocusSession.Status.RUNNING
                elapsed_seconds = 0
                ended_at = None

            session, created_session = FocusSession.objects.get_or_create(
                meeting=meeting,
                defaults={
                    "user": request.user,
                    "kind": FocusSession.Kind.MEETING,
                    "planned_minutes": planned_minutes,
                    "started_at": meeting.starts_at,
                    "ended_at": ended_at,
                    "status": session_status,
                    "elapsed_seconds": elapsed_seconds,
                    "source": FocusSession.Source.MEETING_ACCEPT,
                },
            )

            if not created_session and session.status != FocusSession.Status.CANCELLED:
                session.planned_minutes = planned_minutes
                session.started_at = meeting.starts_at
                session.status = session_status
                session.elapsed_seconds = elapsed_seconds
                session.ended_at = ended_at
                session.save(
                    update_fields=[
                        "planned_minutes",
                        "started_at",
                        "status",
                        "elapsed_seconds",
                        "ended_at",
                        "updated_at",
                    ]
                )

        _sync_meeting_contacts_and_interactions(request.user, meeting)
        data = MeetingDetailSerializer(meeting).data
        data["focus_session_id"] = session.pk
        data["meeting_ended"] = now >= meeting.ends_at
        return Response(data, status=status.HTTP_200_OK)


class MeetingAcceptView(APIView):
    """
    POST /api/calendar/meetings/<pk>/accept/

    Creates or updates the FocusSession linked to this Meeting.
    Returns the Meeting detail + the session id (so the UI can decide whether
    to show the post-meeting mood prompt).

    Status rules:
      - meeting.ends_at <= now  →  session is created as completed with
        elapsed_seconds = full meeting duration
      - meeting.ends_at >  now  →  session is created as running
    """

    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="Accept a meeting and create a linked FocusSession",
        responses={200: MeetingDetailSerializer},
    )
    def post(self, request: Request, pk: int) -> Response:
        from django.http import Http404

        from focus.models import FocusSession

        try:
            meeting = Meeting.objects.select_related(
                "user", "job_context", "project", "linked_task"
            ).get(pk=pk, user=request.user)
        except Meeting.DoesNotExist:
            raise Http404 from None

        now = timezone.now()
        duration_seconds = int((meeting.ends_at - meeting.starts_at).total_seconds())
        planned_minutes = max(1, round(duration_seconds / 60))

        if now >= meeting.ends_at:
            session_status = FocusSession.Status.COMPLETED
            elapsed_seconds = duration_seconds
            ended_at = meeting.ends_at
        else:
            session_status = FocusSession.Status.RUNNING
            elapsed_seconds = 0
            ended_at = None

        with transaction.atomic():
            session, created = FocusSession.objects.get_or_create(
                meeting=meeting,
                defaults={
                    "user": request.user,
                    "kind": FocusSession.Kind.MEETING,
                    "planned_minutes": planned_minutes,
                    "started_at": meeting.starts_at,
                    "ended_at": ended_at,
                    "status": session_status,
                    "elapsed_seconds": elapsed_seconds,
                    "source": FocusSession.Source.MEETING_ACCEPT,
                },
            )

            if not created and session.status != FocusSession.Status.CANCELLED:
                # Re-derive on re-accept (meeting time may have changed)
                session.planned_minutes = planned_minutes
                session.started_at = meeting.starts_at
                session.status = session_status
                session.elapsed_seconds = elapsed_seconds
                session.ended_at = ended_at
                session.save(
                    update_fields=[
                        "planned_minutes",
                        "started_at",
                        "status",
                        "elapsed_seconds",
                        "ended_at",
                        "updated_at",
                    ]
                )

        _sync_meeting_contacts_and_interactions(request.user, meeting)
        meeting.refresh_from_db()
        data = MeetingDetailSerializer(meeting).data
        data["focus_session_id"] = session.pk
        data["meeting_ended"] = now >= meeting.ends_at
        return Response(data)


class MeetingUnattendedView(APIView):
    """
    PATCH /api/calendar/meetings/<pk>/unattended/

    Flips the linked FocusSession to cancelled + zeros elapsed_seconds.
    Idempotent: if already cancelled, returns 200 unchanged.
    404 if no FocusSession exists for the meeting.
    """

    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="Mark a meeting as unattended (cancel its FocusSession)",
        responses={200: MeetingDetailSerializer},
    )
    def patch(self, request: Request, pk: int) -> Response:
        from django.http import Http404

        from focus.models import FocusSession

        try:
            meeting = Meeting.objects.select_related(
                "user", "job_context", "project", "linked_task"
            ).get(pk=pk, user=request.user)
        except Meeting.DoesNotExist:
            raise Http404 from None

        try:
            session = FocusSession.objects.get(meeting=meeting)
        except FocusSession.DoesNotExist:
            return Response(
                {"detail": "No FocusSession linked to this meeting."},
                status=status.HTTP_404_NOT_FOUND,
            )

        session.status = FocusSession.Status.CANCELLED
        session.elapsed_seconds = 0
        session.save(update_fields=["status", "elapsed_seconds", "updated_at"])

        data = MeetingDetailSerializer(meeting).data
        data["focus_session_id"] = session.pk
        data["focus_session_status"] = session.status
        return Response(data)


class MeetingSuggestionListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="List meeting suggestions",
        parameters=[
            OpenApiParameter(
                "status", str, description="Filter by status: pending | approved | dismissed"
            )
        ],
        responses={200: MeetingSuggestionSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        qs = MeetingSuggestion.objects.filter(user=request.user).select_related(
            "meeting", "resulting_task"
        )
        status_filter = request.query_params.get("status")
        meeting_id = request.query_params.get("meeting")
        if status_filter:
            qs = qs.filter(status=status_filter)
        if meeting_id:
            qs = qs.filter(meeting_id=meeting_id)
        return Response(MeetingSuggestionSerializer(qs, many=True).data)


class MeetingSuggestionApproveView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="Approve a suggestion and create a Task",
        responses={200: MeetingSuggestionSerializer},
    )
    def post(self, request: Request, pk: int) -> Response:
        suggestion = _get_suggestion_or_404(request, pk)

        if suggestion.status != SuggestionStatus.PENDING:
            return Response(
                {"detail": f"Suggestion is already {suggestion.status}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        from tasks.models import Task, TaskSource, TaskStatus

        with transaction.atomic():
            task = Task.objects.create(
                title=suggestion.title,
                ai_description=suggestion.description,
                context=suggestion.meeting.job_context,
                project=suggestion.meeting.project,
                source=TaskSource.AI_MEETING_EXTRACT,
                status=TaskStatus.ACTIVE,
                ai_generated=True,
                linked_meeting=suggestion.meeting,
                created_by=request.user,
            )
            suggestion.status = SuggestionStatus.APPROVED
            suggestion.approved_at = timezone.now()
            suggestion.resulting_task = task
            suggestion.save(update_fields=["status", "approved_at", "resulting_task", "updated_at"])

        return Response(MeetingSuggestionSerializer(suggestion).data)


class MeetingSuggestionDismissView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Calendar"],
        summary="Dismiss a suggestion",
        responses={200: MeetingSuggestionSerializer},
    )
    def post(self, request: Request, pk: int) -> Response:
        suggestion = _get_suggestion_or_404(request, pk)

        if suggestion.status != SuggestionStatus.PENDING:
            return Response(
                {"detail": f"Suggestion is already {suggestion.status}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        suggestion.status = SuggestionStatus.DISMISSED
        suggestion.dismissed_at = timezone.now()
        suggestion.save(update_fields=["status", "dismissed_at", "updated_at"])
        return Response(MeetingSuggestionSerializer(suggestion).data)


def _get_suggestion_or_404(request: Request, pk: int) -> MeetingSuggestion:
    from django.http import Http404

    try:
        return MeetingSuggestion.objects.select_related("meeting", "resulting_task").get(
            pk=pk, user=request.user
        )
    except MeetingSuggestion.DoesNotExist:
        raise Http404 from None


def _enqueue_meeting_note_agents(meeting_id: int) -> None:
    """
    Queue best-effort AI processing after the notes file has already been
    written. A broker/API failure must not roll back or mask the user's save.
    """
    from calendar_app.tasks import extract_meeting_suggestions, format_meeting_notes

    for task in (extract_meeting_suggestions, format_meeting_notes):
        try:
            task.delay(meeting_id)
        except Exception:
            logger.exception(
                "%s could not be queued for meeting pk=%s",
                task.name,
                meeting_id,
            )


def _sync_meeting_contacts_and_interactions(
    user,
    meeting: Meeting,
    notes_markdown: str = "",
) -> list:
    """
    Keep the meeting's matched contacts and relationship score inputs in sync.

    Accepting a meeting, editing attendees/context, or saving notes all count
    as the same meeting touchpoint, so interaction creation is idempotent per
    contact and meeting start time.
    """
    job_context = _get_effective_job_context(meeting)
    matched_contacts = _match_attendees(user, meeting, job_context)
    meeting.counterparties.set(matched_contacts)
    _create_interactions(user, meeting, matched_contacts, notes_markdown)
    return matched_contacts


def _match_attendees(user, meeting: Meeting, job_context) -> list:
    """Match attendees_json entries to Contact rows for the meeting's user.

    Uses people.matching.match_attendees so the read path (serializer) and
    the write path (this function) agree on what counts as a match. Exact
    matches back-fill contact.email when the row has none; fuzzy matches do
    not — the user must confirm via the UI's "Merge into …" action.
    """
    from people.matching import match_attendees

    attendees = meeting.attendees_json or []
    qs = Contact.objects.filter(created_by=user)
    if job_context:
        qs = qs.filter(context=job_context)

    skip = {user.email.lower()} if user.email else set()
    matches = match_attendees(attendees, qs, skip_emails=skip)

    contacts: list = []
    for m in matches:
        if not m.is_fuzzy and m.matched_email and not m.contact.email:
            m.contact.email = m.matched_email
            m.contact.save(update_fields=["email"])
        contacts.append(m.contact)
    return contacts


def _create_interactions(user, meeting: Meeting, contacts: list, notes_markdown: str) -> None:
    """Log one neutral meeting Interaction for each matched contact."""
    from people.models import Interaction, InteractionType, Sentiment

    summary = notes_markdown[:280] if notes_markdown else meeting.title[:280]
    for contact in contacts:
        existing = Interaction.objects.filter(
            contact=contact,
            interaction_type=InteractionType.MEETING,
            occurred_at=meeting.starts_at,
            created_by=user,
        ).first()
        if existing:
            if notes_markdown and not existing.summary:
                existing.summary = summary
                existing.save(update_fields=["summary", "updated_at"])
            continue

        Interaction.objects.create(
            contact=contact,
            interaction_type=InteractionType.MEETING,
            sentiment=Sentiment.NEUTRAL,
            summary=summary,
            occurred_at=meeting.starts_at,
            created_by=user,
        )
