from django.utils import timezone
from rest_framework import serializers

from core.models import JobContext
from people.models import Contact
from tasks.models import Project, Task, TaskNudge, TaskStatus


def _enforce_high_stakes_cap(user_id, exclude_pk=None):
    """Raises ValidationError if the user already has 3 active high-stakes tasks."""
    if user_id is None:
        return
    qs = Task.objects.filter(created_by_id=user_id, is_high_stakes=True).exclude(
        status=TaskStatus.COMPLETED
    )
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    if qs.count() >= 3:
        raise serializers.ValidationError(
            {"is_high_stakes": "Max 3 active high-stakes tasks. Resolve one first."}
        )


class ProjectSerializer(serializers.ModelSerializer):
    context_slug = serializers.SlugRelatedField(
        slug_field="slug",
        queryset=JobContext.objects.all(),
        source="context",
        write_only=True,
        required=False,
        allow_null=True,
    )
    context = serializers.SerializerMethodField(read_only=True)
    active_task_count = serializers.SerializerMethodField(read_only=True)
    completed_task_count = serializers.SerializerMethodField(read_only=True)

    def get_context(self, obj):
        if obj.context:
            return {
                "id": obj.context.id,
                "name": obj.context.name,
                "slug": obj.context.slug,
                "color_hex": obj.context.color_hex,
            }
        return None

    def get_active_task_count(self, obj):
        return obj.tasks.filter(status="active", parent__isnull=True).count()

    def get_completed_task_count(self, obj):
        return obj.tasks.filter(status="completed", parent__isnull=True).count()

    class Meta:
        model = Project
        fields = [
            "id",
            "title",
            "slug",
            "description",
            "context",
            "context_slug",
            "status",
            "start_date",
            "end_date",
            "notes_path",
            "active_task_count",
            "completed_task_count",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "slug",
            "notes_path",
            "active_task_count",
            "completed_task_count",
            "created_by",
            "created_at",
            "updated_at",
        ]


class ProjectDetailSerializer(ProjectSerializer):
    """Project + nested top-level tasks with subtasks. Used by the detail view."""

    tasks = serializers.SerializerMethodField(read_only=True)

    def get_tasks(self, obj):
        top_level = (
            obj.tasks.filter(parent__isnull=True)
            .prefetch_related("subtasks", "collaborators")
            .order_by("status", "priority", "-created_at")
        )
        return TaskListSerializer(top_level, many=True).data

    class Meta(ProjectSerializer.Meta):
        fields = [*ProjectSerializer.Meta.fields, "tasks"]
        read_only_fields = [*ProjectSerializer.Meta.read_only_fields, "tasks"]


class TaskListSerializer(serializers.ModelSerializer):
    """Lightweight read-only serializer for task list endpoints."""

    # Collaborators: just the handle (display name), nothing heavy
    collaborators = serializers.SerializerMethodField(read_only=True)

    # Project: id + title only
    project = serializers.SerializerMethodField(read_only=True)

    # Context: name + color for rendering pills
    context = serializers.SerializerMethodField(read_only=True)

    # Subtasks: compact shape for inline checklist rendering on parent cards
    subtasks = serializers.SerializerMethodField(read_only=True)

    nudge = serializers.SerializerMethodField(read_only=True)

    def get_nudge(self, obj):
        try:
            return obj.nudge.body
        except TaskNudge.DoesNotExist:
            return None

    def get_collaborators(self, obj):
        return [{"id": c.id, "handle": c.handle} for c in obj.collaborators.all()]

    def get_project(self, obj):
        if obj.project:
            return {"id": obj.project.id, "title": obj.project.title}
        return None

    def get_context(self, obj):
        if obj.context:
            return {
                "id": obj.context.id,
                "name": obj.context.name,
                "slug": obj.context.slug,
                "color_hex": obj.context.color_hex,
            }
        return None

    def get_subtasks(self, obj):
        # Subtasks are top-level=False so never call recursively. The list endpoint
        # prefetches obj.subtasks; for the detail endpoint this is a single query.
        return [
            {
                "id": s.id,
                "title": s.title,
                "status": s.status,
                "order": s.order,
                "completed_at": s.completed_at,
            }
            for s in obj.subtasks.all().order_by("order", "created_at")
        ]

    class Meta:
        model = Task
        fields = [
            "id",
            "title",
            "priority",
            "status",
            "source",
            "deadline",
            "estimated_minutes",
            "actual_minutes",
            "created_at",
            "completed_at",
            "completion_signal",
            "next_action",
            "snoozed_until",
            "deferred_until",
            "is_high_stakes",
            "stakes_reason",
            "is_boss_of_day",
            "context",
            "project",
            "collaborators",
            "subtasks",
            "ai_generated",
            "ai_description",
            "nudge",
        ]
        read_only_fields = fields


class TaskCreateSerializer(serializers.ModelSerializer):
    """Write serializer for task creation. Returns the same lightweight shape on success."""

    context_slug = serializers.SlugRelatedField(
        slug_field="slug",
        queryset=JobContext.objects.all(),
        source="context",
        write_only=True,
        required=False,
        allow_null=True,
    )
    project_id = serializers.PrimaryKeyRelatedField(
        queryset=Project.objects.all(),
        source="project",
        write_only=True,
        required=False,
        allow_null=True,
    )
    collaborator_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        write_only=True,
        source="collaborators",
        queryset=Contact.objects.all(),
        required=False,
    )

    # Read fields returned after save
    context = serializers.SerializerMethodField(read_only=True)
    project = serializers.SerializerMethodField(read_only=True)
    status = serializers.ChoiceField(
        choices=["active", "completed"],
        required=False,
        default=TaskStatus.ACTIVE,
    )

    def get_context(self, obj):
        if obj.context:
            return {
                "id": obj.context.id,
                "name": obj.context.name,
                "slug": obj.context.slug,
                "color_hex": obj.context.color_hex,
            }
        return None

    def get_project(self, obj):
        if obj.project:
            return {"id": obj.project.id, "title": obj.project.title}
        return None

    def validate_project_id(self, project):
        if project is None:
            return None
        request = self.context.get("request")
        if request and project.created_by_id not in (request.user.id, None):
            raise serializers.ValidationError("Project not found.")
        return project

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if attrs.get("is_high_stakes"):
            request = self.context.get("request")
            user_id = request.user.id if request and request.user.is_authenticated else None
            _enforce_high_stakes_cap(user_id)
        return attrs

    def create(self, validated_data):
        if validated_data.get("status") == TaskStatus.COMPLETED:
            validated_data["completed_at"] = timezone.now()
        return super().create(validated_data)

    class Meta:
        model = Task
        fields = [
            "id",
            "title",
            "priority",
            "context_slug",
            "project_id",
            "collaborator_ids",
            "deadline",
            "estimated_minutes",
            "ai_description",
            "status",
            "completion_signal",
            "is_high_stakes",
            "stakes_reason",
            "is_boss_of_day",
            # read-only response fields
            "ai_generated",
            "context",
            "project",
            "created_at",
        ]
        read_only_fields = ["id", "ai_generated", "created_at"]


class SubTaskCreateSerializer(serializers.ModelSerializer):
    """Strict whitelist serializer for subtask creation.

    Rejects any field that does not belong on a subtask (due_date, project,
    context, etc.). The parent FK is set by the view from the URL, not the
    client payload — clients posting `parent` here are ignored.
    """

    class Meta:
        model = Task
        fields = ["id", "title", "order", "status", "created_at", "completed_at"]
        read_only_fields = ["id", "status", "created_at", "completed_at"]
        extra_kwargs = {
            "order": {"required": False, "default": 0},
        }


class TaskUpdateSerializer(serializers.ModelSerializer):
    """Partial-update serializer: allows editing title, status, and collaborators only."""

    collaborator_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        write_only=True,
        source="collaborators",
        queryset=Contact.objects.all(),
        required=False,
    )
    status = serializers.ChoiceField(
        choices=["active", "completed", "snoozed"],
        required=False,
    )
    parent = serializers.PrimaryKeyRelatedField(
        queryset=Task.objects.all(),
        required=False,
        allow_null=True,
    )
    project_id = serializers.PrimaryKeyRelatedField(
        queryset=Project.objects.all(),
        source="project",
        write_only=True,
        required=False,
        allow_null=True,
    )

    def validate(self, attrs):
        attrs = super().validate(attrs)
        is_high_stakes = attrs.get(
            "is_high_stakes", getattr(self.instance, "is_high_stakes", False)
        )
        if is_high_stakes:
            instance = self.instance
            if instance and instance.parent_id is not None:
                raise serializers.ValidationError(
                    {
                        "is_high_stakes": "Subtasks cannot be flagged high-stakes. Flag the parent instead."
                    }
                )
            next_status = attrs.get("status", instance.status if instance else None)
            if next_status != TaskStatus.COMPLETED and instance is not None:
                _enforce_high_stakes_cap(instance.created_by_id, exclude_pk=instance.pk)
        return attrs

    def validate_parent(self, new_parent):
        # null = promote to top-level. Always allowed.
        if new_parent is None:
            return None
        # Demote: must not already have subtasks (would create depth 2).
        if self.instance and self.instance.subtasks.exists():
            raise serializers.ValidationError(
                "This task has subtasks. Promote them first or delete them before demoting it."
            )
        # New parent must itself be top-level.
        if new_parent.parent_id is not None:
            raise serializers.ValidationError("Subtasks cannot have subtasks.")
        # Ownership scope: user must own the proposed parent.
        request = self.context.get("request")
        if request and new_parent.created_by_id != request.user.id:
            raise serializers.ValidationError("Parent task not found.")
        # Cannot make a task its own parent.
        if self.instance and new_parent.pk == self.instance.pk:
            raise serializers.ValidationError("A task cannot be its own parent.")
        return new_parent

    def validate_project_id(self, project):
        if project is None:
            return None
        request = self.context.get("request")
        if request and project.created_by_id not in (request.user.id, None):
            raise serializers.ValidationError("Project not found.")
        return project

    # Read-back fields
    collaborators = serializers.SerializerMethodField(read_only=True)
    project = serializers.SerializerMethodField(read_only=True)
    context = serializers.SerializerMethodField(read_only=True)

    def get_collaborators(self, obj):
        return [{"id": c.id, "handle": c.handle} for c in obj.collaborators.all()]

    def get_project(self, obj):
        if obj.project:
            return {"id": obj.project.id, "title": obj.project.title}
        return None

    def get_context(self, obj):
        if obj.context:
            return {
                "id": obj.context.id,
                "name": obj.context.name,
                "slug": obj.context.slug,
                "color_hex": obj.context.color_hex,
            }
        return None

    def update(self, instance, validated_data):
        next_status = validated_data.get("status", instance.status)

        if "status" in validated_data:
            if next_status == TaskStatus.COMPLETED:
                validated_data["completed_at"] = timezone.now()
            elif instance.status == TaskStatus.COMPLETED and next_status != TaskStatus.COMPLETED:
                validated_data["completed_at"] = None

        return super().update(instance, validated_data)

    class Meta:
        model = Task
        fields = [
            "id",
            "title",
            "status",
            "collaborator_ids",
            "next_action",
            "snoozed_until",
            "deferred_until",
            "parent",
            "order",
            "project_id",
            "is_high_stakes",
            "stakes_reason",
            "is_boss_of_day",
            # read-back
            "priority",
            "source",
            "deadline",
            "estimated_minutes",
            "actual_minutes",
            "created_at",
            "completed_at",
            "ai_generated",
            "ai_description",
            "context",
            "project",
            "collaborators",
        ]
        read_only_fields = [
            "id",
            "priority",
            "source",
            "deadline",
            "estimated_minutes",
            "actual_minutes",
            "created_at",
            "completed_at",
            "ai_generated",
            "ai_description",
        ]
