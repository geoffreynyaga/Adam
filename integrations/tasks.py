from celery import shared_task

from .services.github import sync_all_repos


@shared_task(name="integrations.tasks.poll_github", bind=True, max_retries=2)
def poll_github(self):
    """Celery beat task — polls all active tracked repos for new GitHub activity."""
    try:
        sync_all_repos()
    except Exception as exc:
        raise self.retry(exc=exc, countdown=60) from exc
