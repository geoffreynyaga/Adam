from django.contrib import admin

from .models import Project, Task


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ['title', 'job_context', 'status', 'deadline']
    list_filter = ['status', 'job_context']
    search_fields = ['title']


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ['title', 'project', 'priority', 'villain_level', 'job_context', 'status', 'deadline']
    list_filter = ['status', 'source', 'job_context']
    search_fields = ['title']
    readonly_fields = ['villain_level', 'created_at', 'completed_at']
