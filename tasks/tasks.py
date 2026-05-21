"""
tasks/tasks.py -- Celery tasks for the tasks app.

Schedule (configured in ADAM/settings/base.py under CELERY_BEAT_SCHEDULE):
  clear-boss-of-day: 21:05 UTC daily (00:05 EAT, just after local midnight)
"""

import logging

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(name='tasks.clear_boss_of_day')
def clear_boss_of_day() -> dict:
    """
    Clear is_boss_of_day on every task at the user's local midnight. The boss
    designation is per-day; yesterday's boss should not linger as today's
    framing.

    Uses .update() so no save()/signal recursion. Returns a summary for logs.
    """
    from tasks.models import Task

    cleared = Task.objects.filter(is_boss_of_day=True).update(is_boss_of_day=False)
    logger.info('tasks.clear_boss_of_day: cleared %d task(s)', cleared)
    return {'cleared': cleared}
