from rest_framework import serializers

from people.api.serializers import ContactSerializer
from people.models import Contact
from tasks.models import Project, Task


class ProjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = [
            'id',
            'title',
            'slug',
            'description',
            'job_context',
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
            'job_context',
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
