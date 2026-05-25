from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone


class Command(BaseCommand):
    help = "Generate nudges for active tasks that are overdue, due today, or due tomorrow."

    def handle(self, *args, **options):
        from intelligence.services.nudge import generate_nudge_for_task
        from tasks.models import Task, TaskStatus

        now = timezone.now()
        tomorrow_end = (now + timedelta(days=1)).replace(hour=23, minute=59, second=59)
        tasks = list(
            Task.objects.filter(
                status=TaskStatus.ACTIVE,
                deadline__lte=tomorrow_end,
            ).select_related("project", "nudge")
        )

        self.stdout.write(f"Found {len(tasks)} task(s) to nudge.")
        ok = 0
        skipped = 0
        for task in tasks:
            result = generate_nudge_for_task(task)
            if result is not None:
                ok += 1
                self.stdout.write(f"  [{ok}] {task.title[:60]}")
            else:
                skipped += 1

        self.stdout.write(self.style.SUCCESS(f"Done. Generated: {ok}, skipped/failed: {skipped}."))
