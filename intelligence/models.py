from django.conf import settings
from django.db import models


class DailyBriefing(models.Model):
    """
    AI-generated daily summary of the user's 360-degree context.

    Generated once per day by the generate_daily_briefing Celery task.
    The summary field is the short paragraph shown in the War Room header.
    full_response stores the raw Claude output for archiving.
    data_snapshot records what was fed in so we can audit drift over time.
    """

    class Status(models.TextChoices):
        NORMAL = "normal", "Normal"
        HEAVY = "heavy", "Heavy"
        CRITICAL = "critical", "Critical"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="daily_briefings",
    )
    report_date = models.DateField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.NORMAL,
    )
    summary = models.TextField(
        help_text="Short paragraph shown in the War Room header.",
    )
    mood_summary = models.TextField(
        blank=True,
        help_text="1-2 sentence mood/energy observation extracted from the MOOD_SUMMARY line. Shown on the metrics card.",
    )
    full_response = models.TextField(
        help_text="Full Claude response for archiving.",
    )
    data_snapshot = models.JSONField(
        help_text="Serialised input data fed to Claude.",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-report_date"]
        unique_together = [("user", "report_date")]

    def __str__(self) -> str:
        return f"DailyBriefing user={self.user_id} date={self.report_date}"


class AIInteraction(models.Model):
    """
    Log of every AI capture interaction — input, Claude's output, user edits, outcome.

    The diff between claude_output and confirmed_payload is reviewed weekly
    and appended to media/skills/capture.md as corrections for the skill file.
    """

    class Outcome(models.TextChoices):
        CONFIRMED = "confirmed", "Confirmed as-is"
        EDITED_THEN_CONFIRMED = "edited_then_confirmed", "Edited then confirmed"
        DISCARDED = "discarded", "Discarded"
        ERROR = "error", "AI Error"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="ai_interactions",
    )
    raw_input = models.TextField(help_text="The original capture text the user typed.")
    context = models.ForeignKey(
        "core.JobContext",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="ai_interactions",
        help_text="Job context selected by user at capture time.",
    )
    claude_output = models.JSONField(
        help_text="The tool_use block(s) Claude returned, as parsed JSON.",
    )
    confirmed_payload = models.JSONField(
        null=True,
        blank=True,
        help_text="The final payload after user review/edits. Null if discarded.",
    )
    user_edits = models.JSONField(
        null=True,
        blank=True,
        help_text="Diff between claude_output and confirmed_payload.",
    )
    outcome = models.CharField(
        max_length=32,
        choices=Outcome.choices,
        default=Outcome.CONFIRMED,
    )
    error_detail = models.JSONField(
        null=True,
        blank=True,
        help_text="For outcome=error: exception type, message, and request payload for debugging.",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"AIInteraction #{self.pk} — {self.outcome} ({self.created_at:%Y-%m-%d})"


class DailyLog(models.Model):
    """
    Factual activity record per user per job context per day.

    Written by the generate_daily_logs Celery task at 23:00 EAT.
    The markdown file at file_path is the source of truth; this row is an index
    that lets the API serve log history without scanning the filesystem.

    Not to be confused with DailyBriefing, which is AI output (morning synthesis).
    DailyLog is raw input that feeds the next morning's briefing.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="daily_logs",
    )
    context = models.ForeignKey(
        "core.JobContext",
        on_delete=models.PROTECT,
        related_name="daily_logs",
    )
    log_date = models.DateField()
    file_path = models.CharField(
        max_length=500,
        help_text="Storage-relative path to the .md file, e.g. notes/user@x.com/<job_context>/daily_logs/2026-04-16.md",
    )
    tasks_created = models.PositiveIntegerField(default=0)
    tasks_completed = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("user", "context", "log_date")]
        ordering = ["-log_date"]

    def __str__(self) -> str:
        return f"DailyLog {self.log_date} {self.context_id} user={self.user_id}"


class PerformanceDimension(models.Model):
    """
    A named area of performance tracked for a specific job context.

    Dimensions are created manually by the user via the admin (or shell).
    When a task is completed, ADAM maps it to relevant dimensions and appends
    an entry to the context's progress.md file.

    Examples: Responsiveness, Delivery, Initiative, Documentation Quality.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="performance_dimensions",
    )
    context = models.ForeignKey(
        "core.JobContext",
        on_delete=models.CASCADE,
        related_name="performance_dimensions",
    )
    name = models.CharField(max_length=100)
    slug = models.SlugField(max_length=100, blank=True)
    description = models.TextField(
        blank=True,
        help_text="What this dimension measures. Used in the LLM prompt for classification.",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("user", "context", "slug")]
        ordering = ["context", "name"]

    def save(self, *args, **kwargs):
        if not self.slug:
            from django.utils.text import slugify

            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.name} ({self.context})"
