from celery import shared_task

from core.services.localhost_notes import cleanup_localhost_notes as cleanup_localhost_notes_service


@shared_task(name="core.cleanup_localhost_notes")
def cleanup_localhost_notes(max_age_hours: float = 24) -> dict:
    return cleanup_localhost_notes_service(max_age_hours=max_age_hours)
