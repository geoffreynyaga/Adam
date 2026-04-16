"""
tasks/signals.py -- Auto-create project note files on Project creation.

When a Project is saved for the first time, two markdown files are created:
  <context_folder>/<project_slug>/index.md    -- purpose, goals, tasks
  <context_folder>/<project_slug>/meetings.md -- append-only meeting log

Files are never overwritten after creation. If the project has no context
with a notes_folder set, the signal silently skips (logs a warning).
"""

import logging
import textwrap
from datetime import date

from django.db.models.signals import post_save
from django.dispatch import receiver

from tasks.models import Project, Task

logger = logging.getLogger(__name__)

INDEX_TEMPLATE = textwrap.dedent("""\
    ---
    title: "{title}"
    context: {context_slug}
    type: project_index
    created: {created_date}
    tags: []
    related: []
    ---

    # {title}

    ## Purpose


    ## Goals

    -

    ## Tasks

    <!-- Auto-populated by ADAM when tasks are created under this project -->
""")

MEETINGS_TEMPLATE = textwrap.dedent("""\
    ---
    title: "{title} - Meetings"
    context: {context_slug}
    type: meetings_log
    created: {created_date}
    related:
      - "[[{slug}/index]]"
    ---

    # {title} - Meetings

    <!-- Append meeting notes below. Format: ## YYYY-MM-DD Topic -->
""")


@receiver(post_save, sender=Project)
def create_project_notes(sender, instance, created, **kwargs):
    if not created:
        return

    ctx = instance.context
    if not ctx or not ctx.notes_folder:
        logger.warning(
            'signals.create_project_notes: project pk=%d has no context with notes_folder set -- skipping',
            instance.pk,
        )
        return

    user = instance.created_by
    if not user:
        logger.warning(
            'signals.create_project_notes: project pk=%d has no created_by -- skipping',
            instance.pk,
        )
        return

    from core.notes import project_prefix, write_note

    try:
        prefix = project_prefix(user, instance)
    except ValueError as exc:
        logger.warning('signals.create_project_notes: %s', exc)
        return

    created_date = instance.created_at.date().isoformat() if instance.created_at else date.today().isoformat()
    fmt = {
        'title': instance.title,
        'context_slug': ctx.slug,
        'slug': instance.slug,
        'created_date': created_date,
    }

    index_path = f'{prefix}/index.md'
    write_note(index_path, INDEX_TEMPLATE.format(**fmt), overwrite=False)

    meetings_path = f'{prefix}/meetings.md'
    write_note(meetings_path, MEETINGS_TEMPLATE.format(**fmt), overwrite=False)

    logger.info(
        'signals.create_project_notes: created notes for project pk=%d at %s',
        instance.pk, prefix,
    )


@receiver(post_save, sender=Task)
def on_task_completed(sender, instance, created, **kwargs):
    """
    When a task transitions to 'completed', enqueue a Celery task to
    map it to performance dimensions and append to progress.md.

    Uses _original_status (set in Task.__init__) to detect the transition.
    Dispatches async so the request is not blocked by an LLM call.
    """
    if created:
        return

    original = getattr(instance, '_original_status', None)
    if instance.status != 'completed' or original == 'completed':
        return

    if not instance.context_id:
        return

    try:
        from intelligence.tasks import record_task_performance
        record_task_performance.delay(instance.pk)
        logger.info('signals.on_task_completed: enqueued record_task_performance for task pk=%d', instance.pk)
    except Exception as exc:
        # Never let a performance logging failure affect the task save.
        logger.warning('signals.on_task_completed: failed to enqueue task pk=%d: %s', instance.pk, exc)
