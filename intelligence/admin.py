from django.contrib import admin

from .models import AIInteraction, DailyBriefing


@admin.register(AIInteraction)
class AIInteractionAdmin(admin.ModelAdmin):
    list_display = ['id', 'user', 'outcome', 'context', 'created_at']
    list_filter = ['outcome', 'context']
    readonly_fields = ['created_at']
    search_fields = ['raw_input']


@admin.register(DailyBriefing)
class DailyBriefingAdmin(admin.ModelAdmin):
    list_display = ['id', 'user', 'report_date', 'created_at']
    list_filter = ['report_date']
    readonly_fields = ['created_at', 'data_snapshot', 'full_response']
    search_fields = ['summary']
    ordering = ['-report_date']
