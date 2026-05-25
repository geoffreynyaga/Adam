"""
intelligence/tasks/daily_logs.py

Writes one daily_log markdown file per active user per job context.
Runs at 23:00 EAT (20:00 UTC) via Celery beat -- before the 06:00 EAT briefing.
No AI calls. Pure DB query + file write.
"""

import logging
from datetime import date

from celery import shared_task
from django.contrib.auth import get_user_model

from ..models import DailyLog

logger = logging.getLogger(__name__)
User = get_user_model()


@shared_task(
    bind=True, max_retries=2, default_retry_delay=120, name="intelligence.tasks.generate_daily_logs"
)
def generate_daily_logs(self):
    from core.models import JobContext
    from core.notes import context_prefix, write_note
    from tasks.models import Task

    today = date.today()
    users = User.objects.filter(is_active=True)

    for user in users:
        contexts = JobContext.objects.filter(notes_folder__gt="")
        for ctx in contexts:
            created = list(
                Task.objects.filter(
                    created_by=user,
                    context=ctx,
                    created_at__date=today,
                )
                .order_by("priority", "created_at")
                .values_list("title", flat=True)
            )
            completed = list(
                Task.objects.filter(
                    created_by=user,
                    context=ctx,
                    status="completed",
                    completed_at__date=today,
                )
                .order_by("completed_at")
                .values_list("title", flat=True)
            )

            if not created and not completed:
                logger.debug(
                    "daily_logs: no activity for user=%d ctx=%s date=%s -- skipping",
                    user.pk,
                    ctx.slug,
                    today,
                )
                continue

            try:
                prefix = context_prefix(user, ctx)
            except ValueError as exc:
                logger.warning("daily_logs: %s", exc)
                continue

            rel_path = f"{prefix}/daily_logs/{today.isoformat()}.md"

            created_lines = "\n".join(f"- [ ] {t}" for t in created) if created else "_None_"
            completed_lines = "\n".join(f"- [x] {t}" for t in completed) if completed else "_None_"

            content = (
                f"---\n"
                f"title: Daily Log {today.isoformat()}\n"
                f"date: {today.isoformat()}\n"
                f"context: {ctx.slug}\n"
                f"type: daily_log\n"
                f"source_mix: ai_only\n"
                f"---\n\n"
                f"## Created\n\n"
                f"[source::ai]\n\n"
                f"{created_lines}\n\n"
                f"## Completed\n\n"
                f"[source::ai]\n\n"
                f"{completed_lines}\n"
            )

            write_note(rel_path, content, overwrite=True)

            DailyLog.objects.update_or_create(
                user=user,
                context=ctx,
                log_date=today,
                defaults={
                    "file_path": rel_path,
                    "tasks_created": len(created),
                    "tasks_completed": len(completed),
                },
            )

            logger.info(
                "daily_logs: wrote user=%d ctx=%s date=%s created=%d completed=%d path=%s",
                user.pk,
                ctx.slug,
                today,
                len(created),
                len(completed),
                rel_path,
            )
