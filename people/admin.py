from django import forms
from django.contrib import admin
from django.utils.html import format_html

from .models import Contact, Interaction, Organisation


class InteractionInline(admin.TabularInline):
    model = Interaction
    extra = 0
    fields = ('interaction_type', 'occurred_at', 'sentiment', 'summary', 'follow_up_required', 'follow_up_at')
    ordering = ('-occurred_at',)


class OrganisationForm(forms.ModelForm):
    colour = forms.CharField(
        widget=forms.TextInput(attrs={'type': 'color', 'style': 'width:60px;height:36px;padding:2px;cursor:pointer;'}),
    )

    class Meta:
        model = Organisation
        fields = '__all__'


@admin.register(Organisation)
class OrganisationAdmin(admin.ModelAdmin):
    form = OrganisationForm
    list_display = ('name', 'colour_swatch', 'job_context')
    list_filter = ('job_context',)
    search_fields = ('name',)

    @admin.display(description='Colour')
    def colour_swatch(self, obj):
        return format_html(
            '<span style="display:inline-block;width:16px;height:16px;border-radius:3px;'
            'background:{};border:1px solid #ccc;vertical-align:middle;"></span>&nbsp;{}',
            obj.colour, obj.colour,
        )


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
