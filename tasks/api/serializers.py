from rest_framework import serializers

from core.models import JobContext
from people.api.serializers import ContactSerializer
from people.models import Contact
from tasks.models import Project, Task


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


class TaskSerializer(serializers.ModelSerializer):
    villain_level = serializers.CharField(read_only=True)
    collaborators = ContactSerializer(many=True, read_only=True)
    collaborator_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        write_only=True,
        source='collaborators',
        queryset=Contact.objects.all(),
        required=False,
    )
    project_id = serializers.PrimaryKeyRelatedField(
        queryset=Project.objects.all(),
        source='project',
        write_only=True,
        required=False,
        allow_null=True,
    )
    project = ProjectSerializer(read_only=True)

    class Meta:
        model = Task
        fields = [
            'id',
            'project',
            'project_id',
            'title',
            'priority',
            'villain_level',
            'context',
            'context_slug',
            'collaborators',
            'collaborator_ids',
            'source',
            'deadline',
            'estimated_minutes',
            'actual_minutes',
            'status',
            'created_by',
            'created_at',
            'completed_at',
        ]
        read_only_fields = ['id', 'villain_level', 'actual_minutes', 'created_by', 'created_at', 'completed_at']
