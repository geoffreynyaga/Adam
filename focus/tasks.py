"""
focus/tasks.py -- Celery tasks for focus session lifecycle.

Schedule (configured in ADAM/settings/base.py under CELERY_BEAT_SCHEDULE):
  complete-meeting-sessions: every 5 minutes (*/5 * * * *)
"""

import logging

from celery import shared_task
from django.utils import timezone

logger = logging.getLogger(__name__)


@shared_task(name="focus.complete_meeting_sessions")
def complete_meeting_sessions() -> dict:
    """
    Find running FocusSessions of kind='meeting' whose linked meeting has ended,
    then flip them to completed and set elapsed_seconds to the full meeting duration.

    This runs every 5 minutes so sessions are closed out promptly after the meeting
    ends rather than waiting for the user to interact with the app.

    Returns a summary dict for logging/monitoring.
    """
    from focus.models import FocusSession

    now = timezone.now()

    sessions = FocusSession.objects.filter(
        kind=FocusSession.Kind.MEETING,
        status=FocusSession.Status.RUNNING,
        meeting__ends_at__lte=now,
        meeting__isnull=False,
    ).select_related("meeting")

    updated = 0
    for session in sessions:
        meeting = session.meeting
        duration_seconds = int((meeting.ends_at - meeting.starts_at).total_seconds())
        session.status = FocusSession.Status.COMPLETED
        session.elapsed_seconds = max(0, duration_seconds)
        session.ended_at = meeting.ends_at
        session.save(update_fields=["status", "elapsed_seconds", "ended_at", "updated_at"])
        updated += 1
        logger.info("FocusSession %d completed for meeting %d", session.pk, meeting.pk)

    return {"completed": updated, "checked_at": now.isoformat()}
