from rest_framework import serializers

from core.models import JobContext


class JobContextSerializer(serializers.ModelSerializer):
    class Meta:
        model = JobContext
        fields = ["id", "name", "slug", "color_hex"]
        read_only_fields = ["id", "slug"]


class CoreSettingsSerializer(serializers.Serializer):
    default_job_context = serializers.PrimaryKeyRelatedField(
        queryset=JobContext.objects.all(),
        allow_null=True,
        required=False,
    )
