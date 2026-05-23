from django.contrib import admin

from .models import Contact, Interaction


class InteractionInline(admin.TabularInline):
    model = Interaction
    extra = 0
    fields = (
        "interaction_type",
        "occurred_at",
        "sentiment",
        "summary",
        "follow_up_required",
        "follow_up_at",
    )
    ordering = ("-occurred_at",)


@admin.register(Contact)
class ContactAdmin(admin.ModelAdmin):
    list_display = (
        "full_name",
        "context",
        "relationship_strength",
        "last_contacted_at",
        "is_active",
    )
    list_filter = ("is_active", "context")
    search_fields = ("full_name", "handle")
    inlines = [InteractionInline]


@admin.register(Interaction)
class InteractionAdmin(admin.ModelAdmin):
    list_display = (
        "contact",
        "interaction_type",
        "sentiment",
        "occurred_at",
        "follow_up_required",
        "follow_up_at",
    )
    list_filter = ("interaction_type", "sentiment", "follow_up_required")
    search_fields = ("contact__full_name", "summary")
    date_hierarchy = "occurred_at"
