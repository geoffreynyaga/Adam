from rest_framework import serializers

from intelligence.models import DailyBriefing


class DailyBriefingSerializer(serializers.ModelSerializer):
    class Meta:
        model = DailyBriefing
        fields = ['id', 'summary', 'status', 'report_date', 'created_at', 'mood_summary']
