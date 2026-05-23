from django.utils import timezone
from rest_framework import serializers

from mood.constants import MOOD_LABELS
from mood.models import Mood


class MoodSerializer(serializers.ModelSerializer):
    labels = serializers.ListField(
        child=serializers.ChoiceField(choices=MOOD_LABELS),
        default=list,
        required=False,
    )

    class Meta:
        model = Mood
        fields = [
            "id",
            "context",
            "captured_at",
            "score",
            "energy",
            "labels",
            "note",
            "mode",
            "range_start",
            "range_end",
            "role",
            "source_kind",
            "focus_session",
            "transaction",
            "meeting",
            "task",
            "ai_interaction",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def validate(self, data):
        source_fields = ["focus_session", "transaction", "meeting", "task"]
        set_sources = [f for f in source_fields if data.get(f) is not None]
        if len(set_sources) > 1:
            raise serializers.ValidationError(
                f"At most one source FK may be set. Got: {set_sources}"
            )

        score = data.get("score")
        energy = data.get("energy")
        if score is not None and not (0 <= score <= 5):
            raise serializers.ValidationError("score must be between 0 and 5.")
        if energy is not None and not (0 <= energy <= 5):
            raise serializers.ValidationError("energy must be between 0 and 5.")

        if "captured_at" not in data:
            data["captured_at"] = timezone.now()

        return data

    def create(self, validated_data):
        validated_data["user"] = self.context["request"].user
        return super().create(validated_data)


class MoodAggregateSerializer(serializers.Serializer):
    """Read-only output shape for the /mood/aggregates/ endpoint."""

    date = serializers.DateField()
    avg_score = serializers.FloatField(allow_null=True)
    avg_energy = serializers.FloatField(allow_null=True)
    count = serializers.IntegerField()


class MoodBySourceSerializer(serializers.Serializer):
    source = serializers.CharField()
    avg_score = serializers.FloatField(allow_null=True)
    count = serializers.IntegerField()
