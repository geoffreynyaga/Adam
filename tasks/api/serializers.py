from rest_framework import serializers
from django.utils import timezone

from core.models import JobContext
from people.models import Contact
from tasks.models import Project, Task, TaskStatus


class ProjectSerializer(serializers.ModelSerializer):
    context_slug = serializers.SlugRelatedField(
        slug_field='slug',
        queryset=JobContext.objects.all(),
        source='context',
        write_only=True,
        required=False,
        allow_null=True,
    )
    context = serializers.SerializerMethodField(read_only=True)

    def get_context(self, obj):
        if obj.context:
            return {'id': obj.context.id, 'name': obj.context.name, 'slug': obj.context.slug, 'color_hex': obj.context.color_hex}
        return None

    class Meta:
        model = Project
        fields = [
            'id',
            'title',
            'slug',
            'description',
            'context',
            'context_slug',
            'status',
            'start_date',
            'deadline',
            'created_by',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'slug', 'created_by', 'created_at', 'updated_at']


class TaskListSerializer(serializers.ModelSerializer):
    """Lightweight read-only serializer for task list endpoints."""

    villain_level = serializers.CharField(read_only=True)

    # Collaborators: just the handle (display name), nothing heavy
    collaborators = serializers.SerializerMethodField(read_only=True)

    # Project: id + title only
    project = serializers.SerializerMethodField(read_only=True)

    # Context: name + color for rendering pills
    context = serializers.SerializerMethodField(read_only=True)

    # Subtasks: compact shape for inline checklist rendering on parent cards
    subtasks = serializers.SerializerMethodField(read_only=True)

    def get_collaborators(self, obj):
        return [{'id': c.id, 'handle': c.handle} for c in obj.collaborators.all()]

    def get_project(self, obj):
        if obj.project:
            return {'id': obj.project.id, 'title': obj.project.title}
        return None

    def get_context(self, obj):
        if obj.context:
            return {'id': obj.context.id, 'name': obj.context.name, 'slug': obj.context.slug, 'color_hex': obj.context.color_hex}
        return None

    def get_subtasks(self, obj):
        # Subtasks are top-level=False so never call recursively. The list endpoint
        # prefetches obj.subtasks; for the detail endpoint this is a single query.
        return [
            {'id': s.id, 'title': s.title, 'status': s.status, 'order': s.order}
            for s in obj.subtasks.all().order_by('order', 'created_at')
        ]

    class Meta:
        model = Task
        fields = [
            'id',
            'title',
            'priority',
            'villain_level',
            'status',
            'source',
            'deadline',
            'estimated_minutes',
            'actual_minutes',
            'created_at',
            'completed_at',
            'next_action',
            'snoozed_until',
            'deferred_until',
            'context',
            'project',
            'collaborators',
            'subtasks',
            'ai_generated',
            'ai_description',
        ]
        read_only_fields = fields


class TaskCreateSerializer(serializers.ModelSerializer):
    """Write serializer for task creation. Returns the same lightweight shape on success."""

    context_slug = serializers.SlugRelatedField(
        slug_field='slug',
        queryset=JobContext.objects.all(),
        source='context',
        write_only=True,
        required=False,
        allow_null=True,
    )
    project_id = serializers.PrimaryKeyRelatedField(
        queryset=Project.objects.all(),
        source='project',
        write_only=True,
        required=False,
        allow_null=True,
    )
    collaborator_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        write_only=True,
        source='collaborators',
        queryset=Contact.objects.all(),
        required=False,
    )

    # Read fields returned after save
    villain_level = serializers.CharField(read_only=True)
    context = serializers.SerializerMethodField(read_only=True)
    project = serializers.SerializerMethodField(read_only=True)

    def get_context(self, obj):
        if obj.context:
            return {'id': obj.context.id, 'name': obj.context.name, 'slug': obj.context.slug, 'color_hex': obj.context.color_hex}
        return None

    def get_project(self, obj):
        if obj.project:
            return {'id': obj.project.id, 'title': obj.project.title}
        return None

    class Meta:
        model = Task
        fields = [
            'id',
            'title',
            'priority',
            'context_slug',
            'project_id',
            'collaborator_ids',
            'deadline',
            'estimated_minutes',
            'ai_description',
            # read-only response fields
            'ai_generated',
            'villain_level',
            'context',
            'project',
            'status',
            'created_at',
        ]
        read_only_fields = ['id', 'ai_generated', 'villain_level', 'status', 'created_at']


class SubTaskCreateSerializer(serializers.ModelSerializer):
    """Strict whitelist serializer for subtask creation.

    Rejects any field that does not belong on a subtask (due_date, project,
    context, etc.). The parent FK is set by the view from the URL, not the
    client payload — clients posting `parent` here are ignored.
    """

    class Meta:
        model = Task
        fields = ['id', 'title', 'order', 'status', 'created_at']
        read_only_fields = ['id', 'status', 'created_at']
        extra_kwargs = {
            'order': {'required': False, 'default': 0},
        }


class TaskUpdateSerializer(serializers.ModelSerializer):
    """Partial-update serializer: allows editing title, status, and collaborators only."""

    collaborator_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        write_only=True,
        source='collaborators',
        queryset=Contact.objects.all(),
        required=False,
    )
    status = serializers.ChoiceField(
        choices=['active', 'completed', 'snoozed'],
        required=False,
    )
    parent = serializers.PrimaryKeyRelatedField(
        queryset=Task.objects.all(),
        required=False,
        allow_null=True,
    )

    def validate_parent(self, new_parent):
        # null = promote to top-level. Always allowed.
        if new_parent is None:
            return None
        # Demote: must not already have subtasks (would create depth 2).
        if self.instance and self.instance.subtasks.exists():
            raise serializers.ValidationError(
                'This task has subtasks. Promote them first or delete them before demoting it.'
            )
        # New parent must itself be top-level.
        if new_parent.parent_id is not None:
            raise serializers.ValidationError('Subtasks cannot have subtasks.')
        # Ownership scope: user must own the proposed parent.
        request = self.context.get('request')
        if request and new_parent.created_by_id != request.user.id:
            raise serializers.ValidationError('Parent task not found.')
        # Cannot make a task its own parent.
        if self.instance and new_parent.pk == self.instance.pk:
            raise serializers.ValidationError('A task cannot be its own parent.')
        return new_parent

    # Read-back fields
    villain_level = serializers.CharField(read_only=True)
    collaborators = serializers.SerializerMethodField(read_only=True)
    project = serializers.SerializerMethodField(read_only=True)
    context = serializers.SerializerMethodField(read_only=True)

    def get_collaborators(self, obj):
        return [{'id': c.id, 'handle': c.handle} for c in obj.collaborators.all()]

    def get_project(self, obj):
        if obj.project:
            return {'id': obj.project.id, 'title': obj.project.title}
        return None

    def get_context(self, obj):
        if obj.context:
            return {'id': obj.context.id, 'name': obj.context.name, 'slug': obj.context.slug, 'color_hex': obj.context.color_hex}
        return None

    def update(self, instance, validated_data):
        next_status = validated_data.get('status', instance.status)

        if 'status' in validated_data:
            if next_status == TaskStatus.COMPLETED:
                validated_data['completed_at'] = timezone.now()
            elif instance.status == TaskStatus.COMPLETED and next_status != TaskStatus.COMPLETED:
                validated_data['completed_at'] = None

        return super().update(instance, validated_data)

    class Meta:
        model = Task
        fields = [
            'id',
            'title',
            'status',
            'collaborator_ids',
            'next_action',
            'snoozed_until',
            'deferred_until',
            'parent',
            'order',
            # read-back
            'priority',
            'villain_level',
            'source',
            'deadline',
            'estimated_minutes',
            'actual_minutes',
            'created_at',
            'completed_at',
            'ai_generated',
            'ai_description',
            'context',
            'project',
            'collaborators',
        ]
        read_only_fields = [
            'id', 'priority', 'villain_level', 'source', 'deadline',
            'estimated_minutes', 'actual_minutes', 'created_at', 'completed_at',
            'ai_generated', 'ai_description',
        ]
