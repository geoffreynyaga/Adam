from rest_framework import serializers

from focus.models import Distraction, FocusSession
from mood.constants import DISTRACTION_TYPE_CHOICES


class DistractionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Distraction
        fields = ['id', 'type', 'at_seconds', 'note', 'created_at']
        read_only_fields = ['id', 'created_at']


class FocusSessionSerializer(serializers.ModelSerializer):
    distractions = DistractionSerializer(many=True, read_only=True)

    class Meta:
        model = FocusSession
        fields = [
            'id',
            'kind',
            'task',
            'meeting',
            'planned_minutes',
            'started_at',
            'ended_at',
            'status',
            'elapsed_seconds',
            'notes',
            'source',
            'distractions',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'distractions']

    def validate(self, data):
        kind = data.get('kind', FocusSession.Kind.TASK)
        if kind == FocusSession.Kind.TASK and not data.get('task'):
            raise serializers.ValidationError('task is required when kind is "task".')
        if kind == FocusSession.Kind.MEETING and not data.get('meeting'):
            raise serializers.ValidationError('meeting is required when kind is "meeting".')
        return data

    def create(self, validated_data):
        validated_data['user'] = self.context['request'].user
        return super().create(validated_data)


class FocusSessionEndSerializer(serializers.Serializer):
    """Payload for the /sessions/<id>/end/ endpoint."""
    status = serializers.ChoiceField(
        choices=[FocusSession.Status.COMPLETED, FocusSession.Status.ENDED_EARLY]
    )
    elapsed_seconds = serializers.IntegerField(min_value=0)
    notes = serializers.CharField(required=False, allow_blank=True)


class RemainingMinutesSerializer(serializers.Serializer):
    """Response shape for /sessions/remaining/?task=<id>."""
    remaining_minutes = serializers.IntegerField()
    prior_elapsed_seconds = serializers.IntegerField()
    prior_session_count = serializers.IntegerField()
