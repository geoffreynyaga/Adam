from django.contrib import admin

from .models import Project, Task


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ['title', 'context', 'status', 'start_date', 'end_date']
    list_filter = ['status', 'context']
    search_fields = ['title']


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ['title', 'parent', 'project', 'priority', 'is_boss_of_day', 'context', 'status', 'is_high_stakes', 'deadline', 'snoozed_until', 'deferred_until']
    list_filter = ['status', 'source', 'context', 'is_high_stakes', 'is_boss_of_day']
    search_fields = ['title', 'next_action', 'stakes_reason']
    raw_id_fields = ['parent']
    readonly_fields = ['created_at', 'completed_at']
