import uuid

from django.db import models
from django.utils.text import slugify

from core.choices import JobContextChoices


class ContactTag(models.TextChoices):
    COLLEAGUE = 'colleague', 'Colleague'
    MANAGER = 'manager', 'Manager'
    PARTNER = 'partner', 'Partner'
    CLIENT = 'client', 'Client'
    INVESTOR = 'investor', 'Investor'
    FAMILY = 'family', 'Family'
    FRIEND = 'friend', 'Friend'
    OTHER = 'other', 'Other'


class InteractionType(models.TextChoices):
    MATTERMOST = 'mm', 'Mattermost'
    MEETING = 'meeting', 'Meeting'
    WHATSAPP = 'whatsapp', 'WhatsApp'
    EMAIL = 'email', 'Email'
    PR_REVIEW = 'pr_review', 'PR Review'
    ISSUE_COMMENT = 'issue_comment', 'Issue Comment'
    NO_REPLY = 'no_reply', 'Outreach — No Reply'
    CALL = 'call', 'Call'
    OTHER = 'other', 'Other'


class Sentiment(models.TextChoices):
    POSITIVE = 'positive', 'Positive'
    NEUTRAL = 'neutral', 'Neutral'
    NEGATIVE = 'negative', 'Negative'


class Organisation(models.Model):
    """A company, agency, or group that contacts belong to."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    name = models.CharField(max_length=200, unique=True)
    job_context = models.CharField(
        max_length=32,
        choices=JobContextChoices.choices,
        blank=True,
        help_text='Which of your job contexts this org primarily relates to.',
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']

    def __str__(self) -> str:
        return self.name


class Contact(models.Model):
    """
    A person the user interacts with professionally or personally.
    Distinct from the Django auth User. Tracks relationship context,
    last contact date, and interaction health for Sally's Rule enforcement.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    full_name = models.CharField(max_length=200)
    handle = models.CharField(
        max_length=40,
        blank=True,
        null=True,
        unique=True,
        help_text='GitHub username, Mattermost handle, etc.',
    )
    organisation = models.ForeignKey(
        Organisation,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='contacts',
    )

    # Relationship health: 0–100, auto-updated by interaction signals.
    relationship_strength = models.PositiveSmallIntegerField(default=0)

    last_contacted_at = models.DateTimeField(null=True, blank=True)

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['full_name']
        indexes = [
            models.Index(fields=['last_contacted_at']),
            models.Index(fields=['is_active']),
        ]

    def save(self, *args, **kwargs) -> None:
        if not self.handle:
            self.handle = slugify(self.full_name).replace('-', '')[:10] or None
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.full_name


class Interaction(models.Model):
    """
    A single meaningful touchpoint with a Contact.

    Stores the full history of every call, message, meeting, and outreach
    attempt so the system can compute relationship health, surface overdue
    follow-ups, and give the AI enough context to generate useful reminders.
    """

    contact = models.ForeignKey(
        Contact,
        on_delete=models.CASCADE,
        related_name='interactions',
    )

    interaction_type = models.CharField(max_length=20, choices=InteractionType.choices)
    sentiment = models.CharField(
        max_length=20,
        choices=Sentiment.choices,
        default=Sentiment.NEUTRAL,
    )

    summary = models.TextField(
        blank=True,
        help_text='Brief notes on what was discussed or decided.',
    )

    occurred_at = models.DateTimeField()

    follow_up_required = models.BooleanField(default=False)
    follow_up_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text='When this follow-up is due. Only relevant if follow_up_required is True.',
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-occurred_at']
        indexes = [
            models.Index(fields=['contact', 'occurred_at']),
            models.Index(fields=['follow_up_required', 'follow_up_at']),
        ]

    def __str__(self) -> str:
        type_label = InteractionType(self.interaction_type).label if self.interaction_type else self.interaction_type
        return f'{type_label} with {self.contact} on {self.occurred_at:%Y-%m-%d}'

    @property
    def effort_logged(self) -> bool:
        """Treat no-reply outreach attempts as effort logs without storing duplicate state."""
        return self.interaction_type == InteractionType.NO_REPLY
