"""
intelligence/tasks/link_notes.py

Weekly task that runs the link_notes management command for all active users.
Processes up to 100 notes per user per run. Notes that already have a populated
## Related section are skipped, so repeated runs only touch new unlinked notes.

Runs Sunday at 9pm EAT (6pm UTC), after the weekly performance analysis.
"""

import logging

from celery import shared_task
from django.core.management import call_command

logger = logging.getLogger(__name__)


@shared_task(
    bind=True, max_retries=1, default_retry_delay=300, name="intelligence.tasks.link_notes"
)
def link_notes(self):
    """
    Run the link_notes management command as a background task.
    Only unlinked notes (no ## Related section with [[...]]) get an API call,
    so the weekly cadence stays cheap as the vault grows.
    """
    try:
        call_command("link_notes", batch_size=100)
    except Exception as exc:
        logger.error("link_notes task failed: %s", exc, exc_info=True)
        raise self.retry(exc=exc) from exc
