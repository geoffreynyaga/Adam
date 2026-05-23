from django.contrib import admin

from .models import Distraction, FocusSession


@admin.register(FocusSession)
class FocusSessionAdmin(admin.ModelAdmin):
    list_display = [
        "id",
        "user",
        "kind",
        "status",
        "planned_minutes",
        "elapsed_seconds",
        "started_at",
    ]
    list_filter = ["kind", "status", "source", "context"]
    search_fields = ["notes"]
    readonly_fields = ["created_at", "updated_at"]
    ordering = ["-started_at"]


@admin.register(Distraction)
class DistractionAdmin(admin.ModelAdmin):
    list_display = ["id", "session", "type", "at_seconds", "created_at"]
    list_filter = ["type"]
    ordering = ["session", "at_seconds"]
