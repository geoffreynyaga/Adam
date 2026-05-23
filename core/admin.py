from django.contrib import admin

from core.models import JobContext


@admin.register(JobContext)
class JobContextAdmin(admin.ModelAdmin):
    list_display = ["name", "slug", "color_hex", "notes_folder", "created_by", "created_at"]
    list_filter = ["created_by"]
    search_fields = ["name", "slug"]
    readonly_fields = ["slug", "created_at"]
    fieldsets = [
        (None, {"fields": ["name", "slug", "color_hex", "notes_folder", "created_by"]}),
        ("Meta", {"fields": ["created_at"], "classes": ["collapse"]}),
    ]
