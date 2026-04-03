from django.contrib import admin

from .models import Contact, Interaction, Organisation


class InteractionInline(admin.TabularInline):
    model = Interaction
    extra = 0
    fields = ('interaction_type', 'occurred_at', 'sentiment', 'summary', 'follow_up_required', 'follow_up_at')
    ordering = ('-occurred_at',)


@admin.register(Organisation)
class OrganisationAdmin(admin.ModelAdmin):
    list_display = ('name', 'job_context')
    list_filter = ('job_context',)
    search_fields = ('name',)


@admin.register(Contact)
class ContactAdmin(admin.ModelAdmin):
    list_display = ('full_name', 'organisation', 'relationship_strength', 'last_contacted_at', 'is_active')
    list_filter = ('is_active', 'organisation')
    search_fields = ('full_name', 'handle', 'organisation__name')
    inlines = [InteractionInline]


@admin.register(Interaction)
class InteractionAdmin(admin.ModelAdmin):
    list_display = ('contact', 'interaction_type', 'sentiment', 'occurred_at', 'follow_up_required', 'follow_up_at')
    list_filter = ('interaction_type', 'sentiment', 'follow_up_required')
    search_fields = ('contact__full_name', 'summary')
    date_hierarchy = 'occurred_at'
