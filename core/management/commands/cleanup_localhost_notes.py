from django.core.management.base import BaseCommand

from core.services.localhost_notes import cleanup_localhost_notes


class Command(BaseCommand):
    help = "Delete expired *.localhost.md files under notes/ and prune empty child directories."

    def add_arguments(self, parser):
        parser.add_argument(
            "--max-age-hours",
            type=float,
            default=24,
            help="Delete localhost notes older than this many hours. Default: 24.",
        )

    def handle(self, *args, **options):
        result = cleanup_localhost_notes(max_age_hours=options["max_age_hours"])
        self.stdout.write(
            self.style.SUCCESS(
                "Deleted {deleted_files} localhost notes and removed "
                "{removed_directories} empty directories.".format(**result)
            )
        )
