from django.conf import settings
from django.db import models


class Mood(models.Model):
    """
    Central record for every emotional signal in the system.

    WHY one table and not columns on Transaction/FocusSession/Meeting:
    The metrics page needs a single timeline of every mood ever logged,
    regardless of where it was logged. Achieving that with distributed columns
    requires a UNION across 4+ tables. A single Mood table makes it a single
    query. See locked decision 1 in opus-mood.md.

    WHY nullable source FKs here (not mood_id on the source tables):
    A single focus session or meeting can generate multiple mood signals
    (procrastinating early, then appreciated late). If the source table held
    the FK, only one mood per source would be possible. Here, multiple Mood
    rows can reference the same session. See locked decision 1.

    WHY both score and energy:
    ADHD literature separates valence (good/bad) from arousal (activated/flat).
    "Anxious" is negative valence + high arousal. "Bored" is negative + low
    arousal. A single 0-5 score conflates both. Collecting energy as a second
    axis lets the daily log surface: "high energy but low mood every Tuesday
    afternoon" instead of a blended average. See locked decision 2.
    """

    class Role(models.TextChoices):
        STANDALONE = "standalone", "Standalone"
        PRE = "pre", "Pre"
        DURING = "during", "During"
        POST = "post", "Post"
        SPEND = "spend", "Spend"
        INFERRED = "inferred", "Inferred"

    class SourceKind(models.TextChoices):
        MANUAL_UI = "manual_ui", "Manual UI"
        FOCUS_SESSION_UI = "focus_session_ui", "Focus Session UI"
        FINANCE_CAPTURE = "finance_capture", "Finance Capture"
        MEETING_POST_CAPTURE = "meeting_post_capture", "Meeting Post Capture"
        AGENT_INFERRED = "agent_inferred", "Agent Inferred"
        VOICE = "voice", "Voice"

    class Mode(models.TextChoices):
        POINT = "point", "Point in time"
        RANGE = "range", "Time range"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="moods",
    )
    context = models.ForeignKey(
        "core.JobContext",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="moods",
    )
    captured_at = models.DateTimeField(
        db_index=True,
        help_text="When the mood was experienced, not when it was logged.",
    )
    score = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        help_text="0 (empty) to 5 (bright). Null when only labels are known.",
    )
    # Separate from score because ADHD patterns depend on BOTH valence and arousal.
    energy = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        help_text="0 (depleted) to 5 (wired). Second axis.",
    )
    labels = models.JSONField(
        default=list,
        blank=True,
        help_text="List of slugs from MOOD_LABELS in mood/constants.py. Multiple allowed.",
    )
    note = models.TextField(blank=True)
    mode = models.CharField(
        max_length=10,
        choices=Mode.choices,
        default=Mode.POINT,
    )
    range_start = models.DateTimeField(null=True, blank=True)
    range_end = models.DateTimeField(null=True, blank=True)
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.STANDALONE,
    )
    source_kind = models.CharField(
        max_length=30,
        choices=SourceKind.choices,
        default=SourceKind.MANUAL_UI,
    )

    # Source linkage. At most one should be set.
    # Enforced at the serializer, not DB level.
    focus_session = models.ForeignKey(
        "focus.FocusSession",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="moods",
    )
    transaction = models.ForeignKey(
        "finance.Transaction",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="moods",
    )
    meeting = models.ForeignKey(
        "calendar_app.Meeting",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="moods",
    )
    task = models.ForeignKey(
        "tasks.Task",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="moods",
    )
    ai_interaction = models.ForeignKey(
        "intelligence.AIInteraction",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="moods",
        help_text="Set when an agent tool call created this mood, not manual entry.",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-captured_at"]

    def __str__(self):
        score_str = f"score={self.score}" if self.score is not None else "no score"
        return f"Mood({score_str} role={self.role} at={self.captured_at:%Y-%m-%d %H:%M})"
