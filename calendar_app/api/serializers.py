from rest_framework import serializers

from core.models import JobContext
from tasks.models import Task
from calendar_app.models import (
    CalendarEvent,
    CalendarFeed,
    CalendarImportBatch,
)


class CalendarFeedSerializer(serializers.ModelSerializer):
    default_job_context_slug = serializers.SlugRelatedField(
        slug_field='slug',
        queryset=JobContext.objects.all(),
        source='default_job_context',
        write_only=True,
        required=False,
        allow_null=True,
    )
    default_job_context = serializers.SerializerMethodField(read_only=True)

    def get_default_job_context(self, obj):
        if obj.default_job_context:
            return {
                'id': obj.default_job_context.id,
                'name': obj.default_job_context.name,
                'slug': obj.default_job_context.slug,
                'color_hex': obj.default_job_context.color_hex,
            }
        return None

    class Meta:
        model = CalendarFeed
        fields = [
            'id', 'name', 'slug', 'source_type', 'default_job_context',
            'default_job_context_slug', 'color', 'timezone', 'is_active', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'slug', 'created_at', 'updated_at']


class CalendarImportBatchSerializer(serializers.ModelSerializer):
    class Meta:
        model = CalendarImportBatch
        fields = [
            'id', 'feed', 'uploaded_file_name', 'uploaded_file_size_bytes',
            'status', 'events_seen_count', 'events_created_count',
            'events_updated_count', 'events_unchanged_count', 'events_missing_count',
            'error_text', 'started_at', 'finished_at',
        ]
        read_only_fields = fields


class CalendarEventListSerializer(serializers.ModelSerializer):
    """Lightweight serializer for calendar grid rendering."""

    job_context = serializers.SerializerMethodField(read_only=True)
    linked_task_id = serializers.IntegerField(read_only=True)

    def get_job_context(self, obj):
        if obj.job_context:
            return {
                'id': obj.job_context.id,
                'name': obj.job_context.name,
                'slug': obj.job_context.slug,
                'color_hex': obj.job_context.color_hex,
            }
        return None

    class Meta:
        model = CalendarEvent
        fields = [
            'id', 'title', 'starts_at', 'ends_at', 'starts_on_date',
            'is_all_day', 'is_recurring', 'status', 'location',
            'job_context', 'is_cancelled', 'is_missing_from_latest_import',
            'linked_task_id', 'feed',
        ]


class CalendarEventDetailSerializer(serializers.ModelSerializer):
    """Full serializer for event detail panel and PATCH updates."""

    job_context = serializers.SerializerMethodField(read_only=True)
    job_context_slug = serializers.SlugRelatedField(
        slug_field='slug',
        queryset=JobContext.objects.all(),
        source='job_context',
        write_only=True,
        required=False,
        allow_null=True,
    )
    linked_task_id = serializers.PrimaryKeyRelatedField(
        queryset=Task.objects.all(),
        source='linked_task',
        write_only=True,
        required=False,
        allow_null=True,
    )
    linked_task = serializers.SerializerMethodField(read_only=True)

    def get_job_context(self, obj):
        if obj.job_context:
            return {
                'id': obj.job_context.id,
                'name': obj.job_context.name,
                'slug': obj.job_context.slug,
                'color_hex': obj.job_context.color_hex,
            }
        return None

    def get_linked_task(self, obj):
        if obj.linked_task:
            return {'id': obj.linked_task.id, 'title': obj.linked_task.title}
        return None

    def update(self, instance, validated_data):
        # If context is being manually set, record the source
        if 'job_context' in validated_data:
            validated_data['context_source'] = 'manual'
        return super().update(instance, validated_data)

    class Meta:
        model = CalendarEvent
        fields = [
            'id', 'feed', 'title', 'description', 'location',
            'starts_at', 'ends_at', 'starts_on_date', 'timezone',
            'is_all_day', 'is_recurring', 'status', 'busy_status',
            'organizer_email', 'attendee_count', 'attendees_json', 'meeting_url',
            'job_context', 'job_context_slug', 'context_source',
            'linked_task', 'linked_task_id',
            'is_cancelled', 'is_missing_from_latest_import',
            'created_at', 'updated_at',
        ]
        read_only_fields = [
            'id', 'feed', 'starts_on_date', 'context_source',
            'is_cancelled', 'is_missing_from_latest_import', 'created_at', 'updated_at',
        ]
