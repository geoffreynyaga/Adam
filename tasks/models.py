from django.conf import settings
from django.db import models
from django.utils.text import slugify

from core.choices import JobContextChoices
from people.models import Contact


class ProjectStatus(models.TextChoices):
    ACTIVE = 'active', 'Active'
    COMPLETED = 'completed', 'Completed'
    ARCHIVED = 'archived', 'Archived'


class TaskSource(models.TextChoices):
    GITHUB = 'github', 'GitHub'
    MATTERMOST = 'mattermost', 'Mattermost'
    GMAIL = 'gmail', 'Gmail'
    MEET = 'meet', 'Google Meet'
    CALENDAR = 'calendar', 'Calendar'
    MANUAL = 'manual', 'Manual'


class TaskStatus(models.TextChoices):
    ACTIVE = 'active', 'Active'
    COMPLETED = 'completed', 'Completed'
    SNOOZED = 'snoozed', 'Snoozed'
    STALE = 'stale', 'Stale'


class Project(models.Model):
    """
    A named body of work that groups related tasks.

    Serves as the epic layer. Every task can optionally belong to a project,
    but tasks are also valid standalone. A project always has a job context
    so the system can attribute work to the right role.
    """

    title = models.CharField(max_length=255)
    slug = models.SlugField(
        max_length=100,
        blank=True,
        help_text='Auto-generated from title. Used in capture text as /slug syntax.',
    )
    description = models.TextField(blank=True)
    job_context = models.CharField(max_length=32, choices=JobContextChoices.choices)
    status = models.CharField(
        max_length=20,
        choices=ProjectStatus.choices,
        default=ProjectStatus.ACTIVE,
    )
    start_date = models.DateField(null=True, blank=True)
    deadline = models.DateTimeField(null=True, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_projects',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.title)[:100]
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.title


class Task(models.Model):
    """
    A single unit of work.

    Can belong to a Project (epic) or exist standalone. Priority drives the
    villain_level computed property — the AI sets priority from the text dump;
    villain_level is derived, never stored.

    job_context is required even on standalone tasks so every record stays
    within the fixed three-context taxonomy for analytics.
    """

    project = models.ForeignKey(
        Project,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='tasks',
    )
    title = models.CharField(max_length=255)
    priority = models.PositiveSmallIntegerField(
        choices=[(i, str(i)) for i in range(1, 6)],
        default=3,
        help_text='1 = highest. Drives villain_level: 1-2 → boss, 3 → elite, 4-5 → minion.',
    )
    job_context = models.CharField(max_length=32, choices=JobContextChoices.choices)
    collaborators = models.ManyToManyField(
        Contact,
        blank=True,
        related_name='tasks',
    )
    source = models.CharField(
        max_length=20,
        choices=TaskSource.choices,
        default=TaskSource.MANUAL,
    )
    deadline = models.DateTimeField(null=True, blank=True)
    estimated_minutes = models.PositiveIntegerField(default=0)
    actual_minutes = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text='Populated by the focus session system, not set manually.',
    )
    status = models.CharField(
        max_length=20,
        choices=TaskStatus.choices,
        default=TaskStatus.ACTIVE,
    )

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_tasks',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['priority', '-created_at']
        indexes = [
            models.Index(fields=['status']),
            models.Index(fields=['deadline']),
            models.Index(fields=['job_context', 'status']),
        ]

    @property
    def villain_level(self) -> str:
        if self.priority <= 2:
            return 'boss'
        if self.priority == 3:
            return 'elite'
        return 'minion'

    def __str__(self) -> str:
        return self.title
