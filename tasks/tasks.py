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
    Clear is_boss_of_day on every ACTIVE task at the user's local midnight.
    The boss designation is per-day; yesterday's still-active boss should not
    linger as today's framing.

    Completed boss-of-day tasks are intentionally preserved — the flag is a
    permanent training trail of "which tasks did the user deem the boss",
    and wiping it on completed rows would lose that history.

    Uses .update() so no save()/signal recursion. Returns a summary for logs.
    """
    from tasks.models import Task, TaskStatus

    cleared = (
        Task.objects
        .filter(is_boss_of_day=True)
        .exclude(status=TaskStatus.COMPLETED)
        .update(is_boss_of_day=False)
    )
    logger.info('tasks.clear_boss_of_day: cleared %d active task(s)', cleared)
    return {'cleared': cleared}


@shared_task(name='tasks.refresh_nudges')
def refresh_nudges() -> dict:
    """Refresh nudges for tasks that are overdue, due today, or due tomorrow."""
    from datetime import timedelta

    from django.utils import timezone

    from intelligence.services.nudge import generate_nudge_for_task
    from tasks.models import Task, TaskStatus

    now = timezone.now()
    tomorrow_end = (now + timedelta(days=1)).replace(hour=23, minute=59, second=59)
    tasks = Task.objects.filter(
        status=TaskStatus.ACTIVE,
        deadline__lte=tomorrow_end,
    ).select_related('project', 'nudge')

    refreshed = 0
    for task in tasks:
        result = generate_nudge_for_task(task)
        if result is not None:
            refreshed += 1

    logger.info('tasks.refresh_nudges: refreshed %d nudge(s)', refreshed)
    return {'refreshed': refreshed}
