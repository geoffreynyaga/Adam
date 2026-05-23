from django.conf import settings
from django.db import models

from mood.constants import DISTRACTION_TYPE_CHOICES


class FocusSession(models.Model):
    """
    A single block of intentional focus, whether on a Task, a Meeting, or free-form.

    WHY elapsed_seconds is stored and not derived:
    A session can be paused and resumed. During paused windows the clock stops.
    Deriving elapsed from (ended_at - started_at) would include pause time, which
    would overcount focus. elapsed_seconds is incremented only while status='running'
    and frozen when paused or ended. See locked decision 5 in opus-mood.md.

    WHY planned_minutes exists alongside task.estimated_minutes:
    planned_minutes captures what the user committed to at start time. The task
    estimate may change after the session starts. Keeping the session's own
    planned_minutes lets us compute per-session accuracy without re-querying the task.

    WHY unique(meeting) constraint:
    One accepted meeting must produce exactly one FocusSession. UPSERT logic
    (get_or_create) uses this constraint to avoid duplicates when the user
    edits meeting details. See locked decision 6 in opus-mood.md.
    """

    class Kind(models.TextChoices):
        TASK = "task", "Task"
        MEETING = "meeting", "Meeting"
        FREE = "free", "Free focus"

    class Status(models.TextChoices):
        RUNNING = "running", "Running"
        PAUSED = "paused", "Paused"
        COMPLETED = "completed", "Completed"
        ENDED_EARLY = "ended_early", "Ended early"
        CANCELLED = "cancelled", "Cancelled"

    class Source(models.TextChoices):
        MANUAL = "manual", "Manual"
        MEETING_ACCEPT = "meeting_accept", "Meeting accept"
        MEETING_FINISH = "meeting_finish", "Meeting finish"
        AGENT_SUGGESTED = "agent_suggested", "Agent suggested"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="focus_sessions",
    )
    context = models.ForeignKey(
        "core.JobContext",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="focus_sessions",
    )
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.TASK)
    task = models.ForeignKey(
        "tasks.Task",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="focus_sessions",
    )
    # OneToOneField because one accepted meeting maps to exactly one FocusSession.
    # This enforces the dedupe constraint at the DB level cleanly.
    meeting = models.OneToOneField(
        "calendar_app.Meeting",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="focus_session",
    )
    planned_minutes = models.PositiveIntegerField(
        help_text="Minutes committed at session start. Snapshot of the budget at that moment.",
    )
    started_at = models.DateTimeField()
    ended_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(
        max_length=15,
        choices=Status.choices,
        default=Status.RUNNING,
    )
    elapsed_seconds = models.PositiveIntegerField(
        default=0,
        help_text="Accumulated focus time excluding paused windows.",
    )
    notes = models.TextField(
        blank=True,
        help_text="User notes captured mid-session or at end.",
    )
    source = models.CharField(
        max_length=20,
        choices=Source.choices,
        default=Source.MANUAL,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-started_at"]

    def __str__(self):
        label = self.task.title if self.task else (self.meeting_id and "meeting") or "free"
        return f"FocusSession({label} status={self.status} planned={self.planned_minutes}m)"


class Distraction(models.Model):
    """
    A single distraction event within a FocusSession.

    WHY at_seconds instead of just a count:
    Knowing that the user gets pulled away at minute 12 every session is more
    actionable than knowing they logged 4 distractions total. The timing data
    enables pattern analysis: "you consistently lose focus 10-15 minutes in when
    working on canonical tasks in the afternoon". See locked decision 4 in opus-mood.md.
    """

    session = models.ForeignKey(
        FocusSession,
        on_delete=models.CASCADE,
        related_name="distractions",
    )
    type = models.CharField(
        max_length=30,
        choices=DISTRACTION_TYPE_CHOICES,
    )
    at_seconds = models.PositiveIntegerField(
        help_text="Offset in seconds from session.started_at. Used for timing pattern analysis.",
    )
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["at_seconds"]

    def __str__(self):
        return f"Distraction({self.type} at {self.at_seconds}s in session={self.session_id})"
