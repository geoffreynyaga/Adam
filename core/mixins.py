from django.db import models

from .choices import JobContextChoices


class JobContextMixin(models.Model):
    """Reusable job-context field for domain models tied to one top-level context."""

    job_context = models.CharField(max_length=32, choices=JobContextChoices.choices)

    class Meta:
        abstract = True