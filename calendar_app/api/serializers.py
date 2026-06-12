from rest_framework import serializers

from calendar_app.models import CalendarSettings, Meeting, MeetingSuggestion, StagedCalendarEvent
from core.models import JobContext
from people.matching import match_attendees
from people.models import Contact
from tasks.models import Project


class MeetingSyncItemSerializer(serializers.Serializer):
    device_event_id = serializers.CharField(max_length=255)
    device_calendar_id = serializers.CharField(
        max_length=255, allow_blank=True, required=False, default=""
    )
    device_calendar_title = serializers.CharField(
        max_length=255, allow_blank=True, required=False, default=""
    )
    title = serializers.CharField(max_length=500)
    starts_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField()
    location = serializers.CharField(max_length=500, allow_blank=True, required=False, default="")
    organizer_email = serializers.EmailField(allow_blank=True, required=False, default="")
    attendees_json = serializers.ListField(
        child=serializers.DictField(), required=False, default=list
    )
    meeting_url = serializers.URLField(allow_blank=True, required=False, default="")
    recurrence_series_id = serializers.CharField(
        max_length=64, allow_blank=True, required=False, default=""
    )
    is_cancelled = serializers.BooleanField(required=False, default=False)


class MeetingSyncRequestSerializer(serializers.Serializer):
    meetings = MeetingSyncItemSerializer(many=True)


class StagedCalendarEventSyncSerializer(serializers.ModelSerializer):
    confirmed_meeting_id = serializers.SerializerMethodField()
    notes_saved_at = serializers.SerializerMethodField()
    notes_file_path = serializers.SerializerMethodField()
    suggested_is_recurring = serializers.SerializerMethodField()
    is_done = serializers.SerializerMethodField()

    def get_confirmed_meeting_id(self, obj):
        meeting = getattr(obj, "confirmed_meeting", None)
        return meeting.id if meeting else None

    def get_notes_saved_at(self, obj):
        meeting = getattr(obj, "confirmed_meeting", None)
        return meeting.notes_saved_at if meeting else None

    def get_notes_file_path(self, obj):
        meeting = getattr(obj, "confirmed_meeting", None)
        return meeting.notes_file_path if meeting else ""

    def get_suggested_is_recurring(self, obj):
        request = self.context.get("request")
        if not request:
            return False
        return Meeting.objects.filter(
            user=request.user,
            title__iexact=obj.title,
            is_recurring=True,
        ).exists()

    def get_is_done(self, obj):
        meeting = getattr(obj, "confirmed_meeting", None)
        return meeting.is_done if meeting else False

    class Meta:
        model = StagedCalendarEvent
        fields = [
            "id",
            "device_event_id",
            "confirmed_meeting_id",
            "notes_saved_at",
            "notes_file_path",
            "suggested_is_recurring",
            "is_done",
        ]


class StagedCalendarEventListSerializer(serializers.ModelSerializer):
    is_confirmed = serializers.SerializerMethodField()
    confirmed_meeting_id = serializers.SerializerMethodField()

    def get_is_confirmed(self, obj):
        return hasattr(obj, "confirmed_meeting") and obj.confirmed_meeting is not None

    def get_confirmed_meeting_id(self, obj):
        meeting = getattr(obj, "confirmed_meeting", None)
        return meeting.id if meeting else None

    class Meta:
        model = StagedCalendarEvent
        fields = [
            "id",
            "device_event_id",
            "device_calendar_id",
            "device_calendar_title",
            "title",
            "starts_at",
            "ends_at",
            "starts_on_date",
            "location",
            "organizer_email",
            "attendees_json",
            "meeting_url",
            "recurrence_series_id",
            "is_cancelled",
            "is_confirmed",
            "confirmed_meeting_id",
            "created_at",
            "updated_at",
        ]


class StagedCalendarEventAttendeesSerializer(serializers.Serializer):
    attendees_json = serializers.ListField(
        child=serializers.DictField(),
        allow_empty=True,
    )


class StagedEventAcceptSerializer(serializers.Serializer):
    """Request to accept a staged event, optionally copying settings from a past meeting."""

    copy_settings_from_meeting_id = serializers.IntegerField(
        required=False,
        allow_null=True,
        help_text="Optional ID of a past meeting to copy job_context, project, linked_task from.",
    )


class CalendarSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = CalendarSettings
        fields = ["default_job_context", "default_device_calendar_id"]


class MeetingListSerializer(serializers.ModelSerializer):
    job_context = serializers.SerializerMethodField()
    project = serializers.SerializerMethodField()

    def get_job_context(self, obj):
        if not obj.job_context:
            return None
        return {
            "id": obj.job_context.id,
            "name": obj.job_context.name,
            "slug": obj.job_context.slug,
            "color_hex": obj.job_context.color_hex,
        }

    def get_project(self, obj):
        if not obj.project:
            return None
        return {
            "id": obj.project.id,
            "title": obj.project.title,
            "slug": obj.project.slug,
        }

    class Meta:
        model = Meeting
        fields = [
            "id",
            "device_event_id",
            "device_calendar_id",
            "device_calendar_title",
            "title",
            "starts_at",
            "ends_at",
            "starts_on_date",
            "location",
            "organizer_email",
            "attendees_json",
            "meeting_url",
            "recurrence_series_id",
            "job_context",
            "project",
            "linked_task_id",
            "is_one_on_one",
            "is_recurring",
            "is_done",
            "is_cancelled",
            "notes_saved_at",
            "notes_file_path",
        ]


class MeetingDetailSerializer(MeetingListSerializer):
    source_event_id = serializers.IntegerField(read_only=True)
    counterparties = serializers.SerializerMethodField()
    focus_session = serializers.SerializerMethodField()

    def get_focus_session(self, obj):
        try:
            session = obj.focus_session
        except Exception:
            return None
        if session is None:
            return None
        return {"id": session.pk, "status": session.status}

    def get_counterparties(self, obj):
        attendees = obj.attendees_json or []
        if not attendees:
            return []

        # Scope to contacts owned by the meeting's user. When the meeting has
        # a job context, restrict further; otherwise fall back to all active
        # contacts in the user's pool so the UI can still surface known people
        # before notes are saved.
        contacts_qs = Contact.objects.filter(is_active=True, created_by=obj.user_id)
        if obj.job_context_id:
            contacts_qs = contacts_qs.filter(context_id=obj.job_context_id)

        skip = {obj.user.email.lower()} if obj.user.email else set()
        matches = match_attendees(attendees, contacts_qs, skip_emails=skip)

        return [
            {
                "id": str(m.contact.id),
                "full_name": m.contact.full_name,
                "handle": m.contact.handle,
                "email": m.contact.email,
                "aliases": m.contact.aliases or "",
                "matched_email": m.matched_email,
                "is_fuzzy": m.is_fuzzy,
            }
            for m in matches
        ]

    class Meta(MeetingListSerializer.Meta):
        fields = [
            *MeetingListSerializer.Meta.fields,
            "counterparties",
            "focus_session",
            "source_event_id",
            "created_at",
            "updated_at",
        ]


class MeetingSettingsSerializer(serializers.Serializer):
    """Partial update of a confirmed meeting's job context and meeting-type flags."""

    job_context_slug = serializers.SlugRelatedField(
        slug_field="slug",
        queryset=JobContext.objects.all(),
        source="job_context",
        required=False,
        allow_null=True,
    )
    is_one_on_one = serializers.BooleanField(required=False)
    is_recurring = serializers.BooleanField(required=False)
    is_done = serializers.BooleanField(required=False)


class MeetingNotesSerializer(serializers.Serializer):
    notes_markdown = serializers.CharField()
    job_context_slug = serializers.SlugRelatedField(
        slug_field="slug",
        queryset=JobContext.objects.all(),
        source="job_context",
        required=False,
        allow_null=True,
    )
    project_id = serializers.PrimaryKeyRelatedField(
        queryset=Project.objects.all(),
        source="project",
        required=False,
        allow_null=True,
    )
    is_one_on_one = serializers.BooleanField(required=False)
    is_recurring = serializers.BooleanField(required=False)
    notes_file_path = serializers.CharField(required=False, allow_blank=True, default="")


class MeetingAddNotesSerializer(serializers.Serializer):
    notes_markdown = serializers.CharField()
    notes_file_path = serializers.CharField(required=False, allow_blank=True, default="")


class MeetingRenameNotesSerializer(serializers.Serializer):
    filename = serializers.CharField(max_length=255)


class MeetingSuggestionSerializer(serializers.ModelSerializer):
    meeting_title = serializers.CharField(source="meeting.title", read_only=True)
    meeting_date = serializers.DateField(source="meeting.starts_on_date", read_only=True)
    resulting_task_id = serializers.IntegerField(
        source="resulting_task.id", read_only=True, allow_null=True
    )

    class Meta:
        model = MeetingSuggestion
        fields = [
            "id",
            "meeting",
            "meeting_title",
            "meeting_date",
            "title",
            "description",
            "source_excerpt",
            "status",
            "approved_at",
            "dismissed_at",
            "resulting_task_id",
            "created_at",
        ]
        read_only_fields = fields
