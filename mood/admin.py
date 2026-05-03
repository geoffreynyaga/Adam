from django.contrib import admin

from .models import Mood


@admin.register(Mood)
class MoodAdmin(admin.ModelAdmin):
    list_display = ['id', 'user', 'score', 'energy', 'role', 'source_kind', 'captured_at']
    list_filter = ['role', 'source_kind', 'mode', 'context']
    search_fields = ['note', 'labels']
    readonly_fields = ['created_at', 'updated_at']
    ordering = ['-captured_at']
