"""
intelligence/tasks/note_sources.py

Daily task that updates note provenance metadata without renaming files.
Runs at 07:00 EAT via Celery beat.
"""

import logging

from celery import shared_task
from django.core.management import call_command

logger = logging.getLogger(__name__)


@shared_task(
    bind=True,
    max_retries=1,
    default_retry_delay=300,
    name="intelligence.tasks.classify_note_sources",
)
def classify_note_sources(self):
    """
    Run the classify_note_sources management command for all active users.
    This writes source_mix frontmatter based on explicit provenance markers
    in note bodies, while keeping  filenames stable.
    """
    try:
        call_command("classify_note_sources")
    except Exception as exc:
        logger.error("classify_note_sources task failed: %s", exc, exc_info=True)
        raise self.retry(exc=exc) from exc
