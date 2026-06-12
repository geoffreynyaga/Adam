from django.conf import settings
from django.db import models


class StagedCalendarEvent(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="staged_calendar_events",
    )
    device_event_id = models.CharField(max_length=255)
    device_calendar_id = models.CharField(max_length=255, blank=True, default="")
    device_calendar_title = models.CharField(max_length=255, blank=True, default="")
    title = models.CharField(max_length=500)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    # Derived from starts_at by save(); kept as a real column for index-only
    # day-bucket queries and timezone-stable day grouping. Never edit directly.
    starts_on_date = models.DateField(editable=False)
    location = models.CharField(max_length=500, blank=True, default="")
    organizer_email = models.EmailField(blank=True, default="")
    attendees_json = models.JSONField(default=list)
    meeting_url = models.URLField(max_length=500, blank=True, default="")
    recurrence_series_id = models.CharField(max_length=64, blank=True, default="")
    is_cancelled = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["starts_at"]
        unique_together = [("user", "device_event_id")]
        indexes = [
            models.Index(fields=["user", "starts_at"]),
            models.Index(fields=["user", "starts_on_date"]),
            models.Index(fields=["user", "device_calendar_id"]),
        ]

    def save(self, *args, **kwargs):
        if self.starts_at:
            self.starts_on_date = self.starts_at.date()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.title} ({self.starts_at:%Y-%m-%d %H:%M})"


class Meeting(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="meetings",
    )
    source_event = models.OneToOneField(
        "calendar_app.StagedCalendarEvent",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="confirmed_meeting",
    )
    device_event_id = models.CharField(max_length=255)
    device_calendar_id = models.CharField(max_length=255, blank=True, default="")
    device_calendar_title = models.CharField(max_length=255, blank=True, default="")
    title = models.CharField(max_length=500)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    # Derived from starts_at by save(); see StagedCalendarEvent.starts_on_date.
    starts_on_date = models.DateField(editable=False)
    location = models.CharField(max_length=500, blank=True, default="")
    organizer_email = models.EmailField(blank=True, default="")
    attendees_json = models.JSONField(default=list)
    meeting_url = models.URLField(max_length=500, blank=True, default="")
    recurrence_series_id = models.CharField(max_length=64, blank=True, default="")

    job_context = models.ForeignKey(
        "core.JobContext",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="meetings",
    )
    project = models.ForeignKey(
        "tasks.Project",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="meetings",
    )
    linked_task = models.ForeignKey(
        "tasks.Task",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="meetings",
    )
    is_one_on_one = models.BooleanField(default=False)
    is_recurring = models.BooleanField(default=False)
    is_done = models.BooleanField(default=False)
    is_cancelled = models.BooleanField(default=False)

    notes_saved_at = models.DateTimeField(null=True, blank=True)
    notes_file_path = models.CharField(max_length=500, blank=True, default="")

    counterparties = models.ManyToManyField(
        "people.Contact",
        blank=True,
        related_name="meetings",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["starts_at"]
        unique_together = [("user", "device_event_id")]
        indexes = [
            models.Index(fields=["user", "starts_at"]),
            models.Index(fields=["user", "starts_on_date"]),
            models.Index(fields=["user", "device_calendar_id"]),
        ]

    def save(self, *args, **kwargs):
        if self.starts_at:
            self.starts_on_date = self.starts_at.date()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.title} ({self.starts_at:%Y-%m-%d %H:%M})"


class SuggestionStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    APPROVED = "approved", "Approved"
    DISMISSED = "dismissed", "Dismissed"


class MeetingSuggestion(models.Model):
    """
    An AI-extracted action item from a meeting's pasted notes.

    Created by the Haiku extraction Celery task after note-save.
    Approving creates a Task and links it via resulting_task.
    Dismissed rows are retained so the same suggestion is never re-extracted.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="meeting_suggestions",
    )
    meeting = models.ForeignKey(
        Meeting,
        on_delete=models.CASCADE,
        related_name="suggestions",
    )
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    source_excerpt = models.TextField(blank=True, default="")

    status = models.CharField(
        max_length=20,
        choices=SuggestionStatus.choices,
        default=SuggestionStatus.PENDING,
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    dismissed_at = models.DateTimeField(null=True, blank=True)

    resulting_task = models.ForeignKey(
        "tasks.Task",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="meeting_suggestion",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "status"]),
            models.Index(fields=["meeting"]),
        ]

    def __str__(self) -> str:
        return f"[{self.status}] {self.title}"


class CalendarSettings(models.Model):
    """Per-user calendar preferences."""

    class Meta:
        verbose_name_plural = "Calendar Settings"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="calendar_settings",
    )
    default_job_context = models.ForeignKey(
        "core.JobContext",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="calendar_defaults",
        help_text="Pre-selected job context when adding notes to a staged calendar event.",
    )
    default_device_calendar_id = models.CharField(max_length=255, blank=True, default="")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"CalendarSettings user={self.user_id}"
