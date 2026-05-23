from django.core.management.base import BaseCommand

from finance.models import Transaction
from mood.constants import MOOD_LABELS
from mood.models import Mood


class Command(BaseCommand):
    help = "Backfill deprecated Transaction.mood values into Mood rows."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, **options):
        dry_run = options["dry_run"]
        candidates = Transaction.objects.exclude(mood="").select_related("cycle__user", "context")

        scanned = 0
        created = 0
        skipped = 0

        for tx in candidates.iterator():
            scanned += 1
            labels = [tx.mood] if tx.mood in MOOD_LABELS else []
            exists = any(
                labels == (mood.labels or [])
                for mood in Mood.objects.filter(
                    transaction=tx,
                    role=Mood.Role.SPEND,
                    source_kind=Mood.SourceKind.FINANCE_CAPTURE,
                ).only("labels")
            )
            if exists:
                skipped += 1
                continue

            created += 1
            if dry_run:
                continue

            Mood.objects.create(
                user=tx.cycle.user,
                context=tx.context,
                captured_at=tx.occurred_at,
                score=None,
                energy=None,
                labels=labels,
                note="",
                role=Mood.Role.SPEND,
                source_kind=Mood.SourceKind.FINANCE_CAPTURE,
                transaction=tx,
            )

        mode = "dry-run" if dry_run else "write"
        self.stdout.write(
            self.style.SUCCESS(
                f"{mode}: scanned={scanned} created={created} skipped_existing={skipped}"
            )
        )
