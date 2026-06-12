from django.contrib import admin

from .models import CalendarSettings, Meeting, MeetingSuggestion, StagedCalendarEvent


@admin.register(CalendarSettings)
class CalendarSettingsAdmin(admin.ModelAdmin):
    list_display = ["user", "default_job_context", "default_device_calendar_id"]
    raw_id_fields = ["user"]


@admin.register(StagedCalendarEvent)
class StagedCalendarEventAdmin(admin.ModelAdmin):
    list_display = [
        "title",
        "user",
        "starts_at",
        "is_cancelled",
    ]
    list_filter = ["is_cancelled"]
    search_fields = ["title", "device_event_id", "organizer_email"]


@admin.register(Meeting)
class MeetingAdmin(admin.ModelAdmin):
    list_display = [
        "title",
        "user",
        "starts_at",
        "job_context",
        "project",
        "is_one_on_one",
        "is_recurring",
        "is_done",
        "is_cancelled",
        "notes_saved_at",
    ]
    list_filter = ["is_one_on_one", "is_recurring", "is_done", "is_cancelled", "job_context"]
    search_fields = ["title", "device_event_id", "organizer_email", "notes_file_path"]
    raw_id_fields = ["source_event", "project", "linked_task"]


@admin.register(MeetingSuggestion)
class MeetingSuggestionAdmin(admin.ModelAdmin):
    list_display = ["title", "user", "meeting", "status", "created_at"]
    list_filter = ["status"]
    search_fields = ["title", "description", "meeting__title"]
    raw_id_fields = ["meeting", "resulting_task"]
    readonly_fields = ["approved_at", "dismissed_at", "created_at", "updated_at"]
