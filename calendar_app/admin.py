from django.contrib import admin

from .models import Meeting, StagedCalendarEvent


@admin.register(StagedCalendarEvent)
class StagedCalendarEventAdmin(admin.ModelAdmin):
    list_display = [
        'title',
        'user',
        'starts_at',
        'is_cancelled',
    ]
    list_filter = ['is_cancelled']
    search_fields = ['title', 'device_event_id', 'organizer_email']


@admin.register(Meeting)
class MeetingAdmin(admin.ModelAdmin):
    list_display = [
        'title',
        'user',
        'starts_at',
        'job_context',
        'project',
        'is_one_on_one',
        'is_cancelled',
        'notes_saved_at',
    ]
    list_filter = ['is_one_on_one', 'is_cancelled', 'job_context']
    search_fields = ['title', 'device_event_id', 'organizer_email', 'notes_file_path']
    raw_id_fields = ['source_event', 'project', 'linked_task']
