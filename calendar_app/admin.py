from django.contrib import admin

from .models import CalendarEvent, CalendarEventAnalysis, CalendarFeed, CalendarImportBatch


@admin.register(CalendarFeed)
class CalendarFeedAdmin(admin.ModelAdmin):
    list_display = ['name', 'user', 'source_type', 'default_job_context', 'is_active', 'created_at']
    list_filter = ['source_type', 'is_active', 'default_job_context']
    search_fields = ['name', 'slug']
    readonly_fields = ['slug', 'created_at', 'updated_at']


@admin.register(CalendarImportBatch)
class CalendarImportBatchAdmin(admin.ModelAdmin):
    list_display = [
        'feed', 'status', 'events_seen_count', 'events_created_count',
        'events_updated_count', 'events_missing_count', 'started_at', 'finished_at',
    ]
    list_filter = ['status', 'feed']
    readonly_fields = [
        'started_at', 'finished_at', 'uploaded_file_sha256',
        'events_seen_count', 'events_created_count', 'events_updated_count',
        'events_unchanged_count', 'events_missing_count',
    ]


@admin.register(CalendarEvent)
class CalendarEventAdmin(admin.ModelAdmin):
    list_display = [
        'title', 'feed', 'starts_at', 'ends_at', 'job_context',
        'is_cancelled', 'is_missing_from_latest_import', 'linked_task',
    ]
    list_filter = ['feed', 'job_context', 'is_cancelled', 'is_missing_from_latest_import', 'is_recurring']
    search_fields = ['title', 'ical_uid', 'organizer_email']
    readonly_fields = ['ical_uid', 'recurrence_id', 'source_fingerprint', 'created_at', 'updated_at']
    raw_id_fields = ['linked_task', 'last_import_batch']


@admin.register(CalendarEventAnalysis)
class CalendarEventAnalysisAdmin(admin.ModelAdmin):
    list_display = ['event', 'created_at', 'updated_at']
    readonly_fields = ['created_at', 'updated_at']
    raw_id_fields = ['event']
