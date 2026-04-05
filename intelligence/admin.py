from django.contrib import admin

from .models import AIInteraction


@admin.register(AIInteraction)
class AIInteractionAdmin(admin.ModelAdmin):
    list_display = ['id', 'user', 'outcome', 'context', 'created_at']
    list_filter = ['outcome', 'context']
    readonly_fields = ['created_at']
    search_fields = ['raw_input']
