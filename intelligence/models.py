from django.conf import settings
from django.db import models


class AIInteraction(models.Model):
    """
    Log of every AI capture interaction — input, Claude's output, user edits, outcome.

    The diff between claude_output and confirmed_payload is reviewed weekly
    and appended to media/skills/capture.md as corrections for the skill file.
    """

    class Outcome(models.TextChoices):
        CONFIRMED = 'confirmed', 'Confirmed as-is'
        EDITED_THEN_CONFIRMED = 'edited_then_confirmed', 'Edited then confirmed'
        DISCARDED = 'discarded', 'Discarded'
        ERROR = 'error', 'AI Error'

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='ai_interactions',
    )
    raw_input = models.TextField(help_text='The original capture text the user typed.')
    context = models.ForeignKey(
        'core.JobContext',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='ai_interactions',
        help_text='Job context selected by user at capture time.',
    )
    claude_output = models.JSONField(
        help_text='The tool_use block(s) Claude returned, as parsed JSON.',
    )
    confirmed_payload = models.JSONField(
        null=True,
        blank=True,
        help_text='The final payload after user review/edits. Null if discarded.',
    )
    user_edits = models.JSONField(
        null=True,
        blank=True,
        help_text='Diff between claude_output and confirmed_payload.',
    )
    outcome = models.CharField(
        max_length=32,
        choices=Outcome.choices,
        default=Outcome.CONFIRMED,
    )
    error_detail = models.JSONField(
        null=True,
        blank=True,
        help_text='For outcome=error: exception type, message, and request payload for debugging.',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self) -> str:
        return f'AIInteraction #{self.pk} — {self.outcome} ({self.created_at:%Y-%m-%d})'
