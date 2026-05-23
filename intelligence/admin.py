from django.contrib import admin

from .models import AIInteraction, DailyBriefing, DailyLog, PerformanceDimension


@admin.register(AIInteraction)
class AIInteractionAdmin(admin.ModelAdmin):
    list_display = ["id", "user", "outcome", "context", "created_at"]
    list_filter = ["outcome", "context"]
    readonly_fields = ["created_at"]
    search_fields = ["raw_input"]


@admin.register(DailyBriefing)
class DailyBriefingAdmin(admin.ModelAdmin):
    list_display = ["id", "user", "report_date", "created_at"]
    list_filter = ["report_date"]
    readonly_fields = ["created_at", "data_snapshot", "full_response"]
    search_fields = ["summary"]
    ordering = ["-report_date"]


@admin.register(DailyLog)
class DailyLogAdmin(admin.ModelAdmin):
    list_display = ["log_date", "context", "user", "tasks_created", "tasks_completed", "created_at"]
    list_filter = ["context", "log_date"]
    readonly_fields = ["created_at", "file_path"]
    ordering = ["-log_date"]


@admin.register(PerformanceDimension)
class PerformanceDimensionAdmin(admin.ModelAdmin):
    list_display = ["name", "slug", "context", "user", "created_at"]
    list_filter = ["context", "user"]
    search_fields = ["name", "description"]
    readonly_fields = ["created_at"]
    fieldsets = [
        (None, {"fields": ["user", "context", "name", "slug", "description"]}),
        ("Meta", {"fields": ["created_at"], "classes": ["collapse"]}),
    ]
