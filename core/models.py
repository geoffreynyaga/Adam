from django.conf import settings
from django.db import models
from django.utils.text import slugify


class JobContext(models.Model):
    """
    A named work context (e.g. Job A, Job B, Personal).

    Replaces the hardcoded JobContextChoices enum so the user can create,
    rename, and recolour contexts through the admin without any code changes.
    The slug is the stable key used across API requests and raw capture text.
    """

    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(
        max_length=100,
        unique=True,
        blank=True,
        help_text='Auto-generated from name. Used as the stable API key.',
    )
    color_hex = models.CharField(
        max_length=7,
        default='#64748B',
        help_text='Hex color shown in UI pills (e.g. #0EA5E9).',
    )
    notes_folder = models.CharField(
        max_length=100,
        blank=True,
        help_text='Folder name inside media/notes/<email>/. Must match the on-disk folder exactly (case-sensitive).',
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='job_contexts',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)[:100]
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


__all__ = ['JobContext']
