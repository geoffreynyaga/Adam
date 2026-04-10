from django.core.management.base import BaseCommand

from integrations.services.github import sync_all_repos


class Command(BaseCommand):
    help = 'Poll GitHub for new PRs, issues, and comments and create tasks.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--repo',
            type=str,
            default=None,
            metavar='owner/repo',
            help='Only sync a specific repo, e.g. canonical/multipass',
        )

    def handle(self, *args, **options):
        repo_filter = options.get('repo')
        if repo_filter:
            self.stdout.write(f'Syncing repo: {repo_filter}')
        else:
            self.stdout.write('Syncing all active tracked repos…')

        result = sync_all_repos(repo_filter=repo_filter)

        self.stdout.write(self.style.SUCCESS(f'\nDone — {result}'))

        if result.errors:
            self.stdout.write(self.style.WARNING('\nErrors:'))
            for err in result.errors:
                self.stdout.write(f'  • {err}')
