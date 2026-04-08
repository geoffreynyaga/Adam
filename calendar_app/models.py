from django.conf import settings
from django.db import models
from django.utils.text import slugify


class CalendarSourceType(models.TextChoices):
    ICS_UPLOAD = 'ics_upload', 'ICS Upload'


class ImportBatchStatus(models.TextChoices):
    RUNNING = 'running', 'Running'
    SUCCESS = 'success', 'Success'
    PARTIAL = 'partial', 'Partial'
    FAILED = 'failed', 'Failed'


class EventContextSource(models.TextChoices):
    FEED_DEFAULT = 'feed_default', 'Feed Default'
    MANUAL = 'manual', 'Manual'
    AI_INFERRED = 'ai_inferred', 'AI Inferred'


class CalendarFeed(models.Model):
    """
    A saved calendar source (e.g. one team calendar per job context).

    The same ICS file can be re-uploaded against this feed to upsert events.
    Stable identity keeps event links, notes, and manual overrides intact
    across re-imports.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='calendar_feeds',
    )
    name = models.CharField(max_length=200)
    slug = models.SlugField(
        max_length=200,
        blank=True,
        help_text='Auto-generated from name.',
    )
    source_type = models.CharField(
        max_length=20,
        choices=CalendarSourceType.choices,
        default=CalendarSourceType.ICS_UPLOAD,
    )
    default_job_context = models.ForeignKey(
        'core.JobContext',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='calendar_feeds',
        help_text='Default context applied to events imported from this feed.',
    )
    timezone = models.CharField(
        max_length=100,
        blank=True,
        help_text='Override timezone for events that lack one (e.g. Africa/Nairobi).',
    )
    color = models.CharField(
        max_length=7,
        blank=True,
        help_text='Hex color for calendar event blocks (e.g. #EA580C). Auto-set from default_job_context.color_hex if blank.',
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)[:200]
        if not self.color and self.default_job_context_id:
            from core.models import JobContext
            hex_val = JobContext.objects.filter(pk=self.default_job_context_id).values_list('color_hex', flat=True).first()
            if hex_val:
                self.color = hex_val
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class CalendarImportBatch(models.Model):
    """
    One row per ICS upload. Provides an audit trail and import diagnostics.
    """

    feed = models.ForeignKey(
        CalendarFeed,
        on_delete=models.CASCADE,
        related_name='import_batches',
    )
    uploaded_file = models.FileField(upload_to='calendar/imports/')
    uploaded_file_name = models.CharField(max_length=255, blank=True)
    uploaded_file_size_bytes = models.PositiveIntegerField(default=0)
    uploaded_file_sha256 = models.CharField(max_length=64, blank=True)

    status = models.CharField(
        max_length=20,
        choices=ImportBatchStatus.choices,
        default=ImportBatchStatus.RUNNING,
    )
    events_seen_count = models.IntegerField(default=0)
    events_created_count = models.IntegerField(default=0)
    events_updated_count = models.IntegerField(default=0)
    events_unchanged_count = models.IntegerField(default=0)
    events_missing_count = models.IntegerField(default=0)

    error_text = models.TextField(blank=True)

    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-started_at']

    def __str__(self) -> str:
        return f'{self.feed.name} import @ {self.started_at:%Y-%m-%d %H:%M}'


class CalendarEvent(models.Model):
    """
    One normalized event row per logical meeting instance.

    Matched on feed + ical_uid + recurrence_id. Re-imports upsert in place
    so notes, linked tasks, and manual context overrides survive.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='calendar_events',
    )
    feed = models.ForeignKey(
        CalendarFeed,
        on_delete=models.CASCADE,
        related_name='events',
    )
    last_import_batch = models.ForeignKey(
        CalendarImportBatch,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='events',
    )

    # ICS identity fields
    ical_uid = models.CharField(max_length=500)
    recurrence_id = models.CharField(
        max_length=200,
        blank=True,
        default='',
        help_text='RECURRENCE-ID from ICS. Empty string for base (non-overridden) instances.',
    )
    sequence = models.IntegerField(null=True, blank=True)
    dtstamp = models.DateTimeField(null=True, blank=True)
    last_modified_at = models.DateTimeField(null=True, blank=True)

    # Core event data
    title = models.CharField(max_length=500)
    description = models.TextField(blank=True)
    location = models.CharField(max_length=500, blank=True)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    starts_on_date = models.DateField(
        help_text='Date portion of starts_at — used for day-based filtering without timezone math.',
    )
    timezone = models.CharField(max_length=100, blank=True)
    is_all_day = models.BooleanField(default=False)
    is_recurring = models.BooleanField(default=False)

    # Status
    status = models.CharField(
        max_length=50,
        blank=True,
        help_text='ICS STATUS value: TENTATIVE, CONFIRMED, CANCELLED.',
    )
    busy_status = models.CharField(
        max_length=50,
        blank=True,
        help_text='ICS TRANSP value: OPAQUE (busy) or TRANSPARENT (free).',
    )

    # People
    organizer_email = models.EmailField(blank=True)
    attendee_count = models.PositiveIntegerField(default=0)
    attendees_json = models.JSONField(
        default=list,
        help_text='List of {email, cn, role, status} dicts.',
    )
    meeting_url = models.URLField(blank=True)

    # Context
    job_context = models.ForeignKey(
        'core.JobContext',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='calendar_events',
    )
    context_source = models.CharField(
        max_length=20,
        choices=EventContextSource.choices,
        default=EventContextSource.FEED_DEFAULT,
    )

    # Task link — FK lives here so fetching an event immediately yields the task id.
    # Deleting a Task sets this to null; the event is preserved.
    linked_task = models.ForeignKey(
        'tasks.Task',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='calendar_events',
        help_text='Optional task this meeting is associated with.',
    )

    # Raw / normalized payloads
    provider_payload_json = models.JSONField(
        default=dict,
        help_text='Raw ICS VEVENT properties as a dict.',
    )
    normalized_payload_json = models.JSONField(
        default=dict,
        help_text='Normalized event dict used for change-detection.',
    )
    source_fingerprint = models.CharField(
        max_length=64,
        blank=True,
        help_text='SHA-256 fallback fingerprint for ICS files with unreliable UIDs.',
    )

    # Import flags
    is_cancelled = models.BooleanField(default=False)
    is_missing_from_latest_import = models.BooleanField(
        default=False,
        help_text='Set when a future event is absent from the latest import for this feed.',
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['starts_at']
        unique_together = ['feed', 'ical_uid', 'recurrence_id']
        indexes = [
            models.Index(fields=['starts_at']),
            models.Index(fields=['starts_on_date']),
            models.Index(fields=['feed', 'is_cancelled', 'is_missing_from_latest_import']),
        ]

    def __str__(self) -> str:
        return f'{self.title} ({self.starts_at:%Y-%m-%d %H:%M})'


class CalendarEventAnalysis(models.Model):
    """
    Optional AI analysis row per event.

    OneToOne so the event row stays lean. Notes and summaries are preserved
    across re-imports because the event PK never changes.
    """

    event = models.OneToOneField(
        CalendarEvent,
        on_delete=models.CASCADE,
        related_name='analysis',
    )
    note_file_path = models.CharField(max_length=500, blank=True)
    raw_notes_markdown = models.TextField(blank=True)
    summary_markdown = models.TextField(blank=True)
    recommendations_markdown = models.TextField(blank=True)
    next_steps_json = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f'Analysis for {self.event}'
