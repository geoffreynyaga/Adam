"""
tasks/signals.py -- Auto-create project note file on Project creation.

When a Project is saved for the first time, a single markdown file is created at:
  <context_folder>/projects/<project_slug>/<project_slug>.md

The file is named after the slug (not index.md) so the Obsidian graph view
shows meaningful node names. The path is stored on Project.notes_path.

If the project has no context with a notes_folder set, the signal silently
skips (logs a warning).
"""

import logging
import textwrap
from datetime import date

from django.db.models.signals import post_save
from django.dispatch import receiver

from tasks.models import Project, Task, TaskStatus

logger = logging.getLogger(__name__)

PROJECT_TEMPLATE = textwrap.dedent("""\
    ---
    title: "{title}"
    context: {context_slug}
    type: project
    created: {created_date}
    start_date: {start_date}
    end_date: {end_date}
    tags: []
    related: []
    ---

    # {title}

    ## Purpose


    ## Goals

    -

    ## Log

    <!-- Newest entries prepended above this line by ADAM when tasks complete. -->
""")


@receiver(post_save, sender=Project)
def create_project_notes(sender, instance, created, **kwargs):
    if not created:
        return

    ctx = instance.context
    if not ctx or not ctx.notes_folder:
        logger.warning(
            "signals.create_project_notes: project pk=%d has no context with notes_folder set -- skipping",
            instance.pk,
        )
        return

    user = instance.created_by
    if not user:
        logger.warning(
            "signals.create_project_notes: project pk=%d has no created_by -- skipping",
            instance.pk,
        )
        return

    from core.notes import project_md_path, write_note

    try:
        md_path = project_md_path(user, instance)
    except ValueError as exc:
        logger.warning("signals.create_project_notes: %s", exc)
        return

    created_date = (
        instance.created_at.date().isoformat() if instance.created_at else date.today().isoformat()
    )
    fmt = {
        "title": instance.title,
        "context_slug": ctx.slug,
        "slug": instance.slug,
        "created_date": created_date,
        "start_date": instance.start_date.isoformat() if instance.start_date else "",
        "end_date": instance.end_date.isoformat() if instance.end_date else "",
    }

    write_note(md_path, PROJECT_TEMPLATE.format(**fmt), overwrite=False)

    if instance.notes_path != md_path:
        Project.objects.filter(pk=instance.pk).update(notes_path=md_path)

    logger.info(
        "signals.create_project_notes: created notes for project pk=%d at %s",
        instance.pk,
        md_path,
    )


def _prepend_completed_task_to_project(task: Task) -> None:
    """
    Prepend a dated entry for the completed task to its project's markdown file.

    Format:
        ## YYYY-MM-DD <task title>

        <ai_description, or completion_signal, or 'Completed.'>

    Skips silently if the task has no project, no project notes_path, or
    the project owner cannot be resolved.
    """
    project = task.project
    if not project or not project.notes_path:
        return

    user = project.created_by
    if not user:
        return

    completed_at = task.completed_at or date.today()
    date_str = (
        completed_at.date().isoformat()
        if hasattr(completed_at, "date")
        else completed_at.isoformat()
    )

    summary = task.ai_description.strip() if task.ai_description else ""
    if not summary:
        summary = task.completion_signal.strip() if task.completion_signal else ""
    if not summary:
        summary = "Completed."

    block = f"## {date_str} {task.title}\n\n{summary}\n"

    from core.notes import prepend_note

    try:
        prepend_note(project.notes_path, block)
    except Exception as exc:
        logger.warning(
            "signals._prepend_completed_task_to_project: failed for task pk=%d project pk=%d: %s",
            task.pk,
            project.pk,
            exc,
        )


@receiver(post_save, sender=Task)
def on_task_nudge(sender, instance, created, **kwargs):
    """
    Queue nudge generation when:
    - Task is created with a deadline within 48 hours.
    - Task is updated and title, priority, deadline, or is_boss_of_day changed.
    """

    from django.utils import timezone

    from tasks.tasks import refresh_nudges

    deadline = instance.deadline
    if deadline is None:
        return

    now = timezone.now()
    if hasattr(deadline, "date"):
        hours_until = (deadline - now).total_seconds() / 3600
    else:
        hours_until = (deadline - now.date()).days * 24

    if created:
        if hours_until <= 48:
            try:
                refresh_nudges.delay()
            except Exception as exc:
                logger.warning(
                    "signals.on_task_nudge: failed to enqueue on create pk=%d: %s", instance.pk, exc
                )
        return

    watched = ("title", "priority", "deadline", "is_boss_of_day")
    changed = any(
        getattr(instance, f"_original_{field}", None) != getattr(instance, field, None)
        for field in watched
    )
    if changed:
        try:
            refresh_nudges.delay()
        except Exception as exc:
            logger.warning(
                "signals.on_task_nudge: failed to enqueue on update pk=%d: %s", instance.pk, exc
            )


@receiver(post_save, sender=Task)
def on_task_completed(sender, instance, created, **kwargs):
    """
    When a task transitions to 'completed':
      1. Prepend a dated entry to its project's markdown file (synchronous,
         so the file reflects the change immediately).
      2. Enqueue a Celery task to map the completion to performance
         dimensions and append to progress.md.

    Uses _original_status (set in Task.__init__) to detect the transition.
    """
    if created:
        return

    original = getattr(instance, "_original_status", None)
    if instance.status != TaskStatus.COMPLETED or original == TaskStatus.COMPLETED:
        return

    _prepend_completed_task_to_project(instance)

    if not instance.context_id:
        return

    try:
        from intelligence.tasks import record_task_performance

        record_task_performance.delay(instance.pk)
        logger.info(
            "signals.on_task_completed: enqueued record_task_performance for task pk=%d",
            instance.pk,
        )
    except Exception as exc:
        # Never let a performance logging failure affect the task save.
        logger.warning(
            "signals.on_task_completed: failed to enqueue task pk=%d: %s", instance.pk, exc
        )
