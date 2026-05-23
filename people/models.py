import math
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.text import slugify

from core.models import JobContext


class ContactTag(models.TextChoices):
    COLLEAGUE = "colleague", "Colleague"
    MANAGER = "manager", "Manager"
    PARTNER = "partner", "Partner"
    CLIENT = "client", "Client"
    INVESTOR = "investor", "Investor"
    FAMILY = "family", "Family"
    FRIEND = "friend", "Friend"
    OTHER = "other", "Other"


class InteractionType(models.TextChoices):
    MATTERMOST = "mm", "Mattermost"
    MEETING = "meeting", "Meeting"
    WHATSAPP = "whatsapp", "WhatsApp"
    EMAIL = "email", "Email"
    PR_REVIEW = "pr_review", "PR Review"
    ISSUE_COMMENT = "issue_comment", "Issue Comment"
    NO_REPLY = "no_reply", "Outreach — No Reply"
    CALL = "call", "Call"
    OTHER = "other", "Other"


class Sentiment(models.TextChoices):
    POSITIVE = "positive", "Positive"
    NEUTRAL = "neutral", "Neutral"
    NEGATIVE = "negative", "Negative"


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
        help_text="GitHub username, Mattermost handle, etc.",
    )
    description = models.TextField(
        blank=True,
        default="",
        help_text='Who this person is: relationship, context, anything useful for the AI to know (e.g. "cousin, I lend money regularly, informal").',
    )
    aliases = models.TextField(
        blank=True,
        default="",
        help_text='Other names, nicknames, or handles this person goes by. Space or comma separated, e.g. "gnyaga geoffreynyaga mama". Used for @mention lookup and passed to Claude.',
    )
    email = models.EmailField(
        blank=True,
        default="",
        help_text="Primary email address. Used for fast attendee matching against calendar invites.",
    )
    context = models.ForeignKey(
        JobContext,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="contacts",
        help_text="Which job context this contact primarily belongs to.",
    )

    # 0-100 score derived from interaction history via _compute_strength().
    # Recomputed automatically on every Interaction.save(). Do not set manually.
    relationship_strength = models.PositiveSmallIntegerField(default=0)

    last_contacted_at = models.DateTimeField(null=True, blank=True)

    is_active = models.BooleanField(default=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="created_contacts",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["full_name"]
        indexes = [
            models.Index(fields=["last_contacted_at"]),
            models.Index(fields=["is_active"]),
        ]

    def parsed_aliases(self) -> list[str]:
        """Split aliases text on commas and whitespace, return lowercase tokens."""
        import re

        return [t.lower() for t in re.split(r"[\s,]+", self.aliases) if t]

    @staticmethod
    def compute_handle(full_name: str) -> str | None:
        """Mirror the auto-handle rule used by Contact.save()."""
        return slugify(full_name)[:20] or None

    def save(self, *args, **kwargs) -> None:
        if not self.handle:
            self.handle = self.compute_handle(self.full_name)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.full_name


def _compute_strength(contact_pk) -> int:
    """
    Derive a 0-100 relationship-strength score from the full interaction history.

    Formula
    -------
    score = clamp(sum(weight_i * decay_i), 0, 100)

    For each interaction i:
        weight_i  — sentiment contribution:
                      positive  → +10
                      neutral   →  +3
                      negative  →  -5
                      no_reply  →  -2   (outreach with no response; mild drag)

        decay_i   — exponential recency decay:
                      decay_i = e^(-days_since_i / HALF_LIFE)
                      HALF_LIFE = 30 days  →  an interaction loses half its weight
                      every 30 days, reaching ~10 % at 100 days.

    Rationale
    ---------
    • A recent positive meeting counts ~10 pts; the same meeting 30 days ago
      counts ~5 pts; at 90 days it contributes ~1 pt.
    • Relationships naturally decay toward 0 if there are no new interactions —
      no manual "reset" needed.
    • Negative interactions and ghosted outreach actively drag the score down,
      but their damage also fades over time.
    • The raw sum is clamped to [0, 100] so the field stays a clean percentage.
    """
    HALF_LIFE = 30.0
    WEIGHTS = {
        Sentiment.POSITIVE: 10,
        Sentiment.NEUTRAL: 3,
        Sentiment.NEGATIVE: -5,
        InteractionType.NO_REPLY: -2,
    }

    now = timezone.now()
    interactions = Interaction.objects.filter(contact_id=contact_pk).values(
        "sentiment", "interaction_type", "occurred_at"
    )

    total = 0.0
    for ix in interactions:
        days = max((now - ix["occurred_at"]).total_seconds() / 86400, 0)
        decay = math.exp(-days / HALF_LIFE)
        if ix["interaction_type"] == InteractionType.NO_REPLY:
            weight = WEIGHTS[InteractionType.NO_REPLY]
        else:
            weight = WEIGHTS.get(ix["sentiment"], 0)
        total += weight * decay

    return max(0, min(100, round(total)))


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
        related_name="interactions",
    )

    interaction_type = models.CharField(max_length=20, choices=InteractionType.choices)
    sentiment = models.CharField(
        max_length=20,
        choices=Sentiment.choices,
        default=Sentiment.NEUTRAL,
    )

    summary = models.TextField(
        blank=True,
        help_text="Brief notes on what was discussed or decided.",
    )

    occurred_at = models.DateTimeField()

    follow_up_required = models.BooleanField(default=False)
    follow_up_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="When this follow-up is due. Only relevant if follow_up_required is True.",
    )

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_interactions",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-occurred_at"]
        indexes = [
            models.Index(fields=["contact", "occurred_at"]),
            models.Index(fields=["follow_up_required", "follow_up_at"]),
        ]

    def save(self, *args, **kwargs) -> None:
        super().save(*args, **kwargs)
        contact = self.contact

        # Keep last_contacted_at in sync — only advance, never overwrite with older date.
        if contact.last_contacted_at is None or self.occurred_at > contact.last_contacted_at:
            Contact.objects.filter(pk=contact.pk).update(last_contacted_at=self.occurred_at)

        # Recompute relationship_strength from all interactions for this contact.
        Contact.objects.filter(pk=contact.pk).update(
            relationship_strength=_compute_strength(contact.pk),
        )

    @staticmethod
    def compute_strength(contact_pk) -> int:
        """Public entry point — recompute and persist the score from outside a save() call."""
        score = _compute_strength(contact_pk)
        Contact.objects.filter(pk=contact_pk).update(relationship_strength=score)
        return score

    def __str__(self) -> str:
        type_label = (
            InteractionType(self.interaction_type).label
            if self.interaction_type
            else self.interaction_type
        )
        return f"{type_label} with {self.contact} on {self.occurred_at:%Y-%m-%d}"

    @property
    def effort_logged(self) -> bool:
        """Treat no-reply outreach attempts as effort logs without storing duplicate state."""
        return self.interaction_type == InteractionType.NO_REPLY
