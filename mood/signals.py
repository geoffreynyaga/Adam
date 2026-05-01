import logging

from django.db.models.signals import post_save
from django.dispatch import receiver

logger = logging.getLogger(__name__)


@receiver(post_save, sender='mood.Mood')
def set_context_from_source(sender, instance, update_fields, **kwargs):
    """
    Auto-populate Mood.context from the linked source object whenever it is null.

    WHY in a signal and not the serializer:
    The serializer only runs on API saves. Moods can also be created by the
    finance capture agent (Celery), the Celery enricher (Slice 6), or directly
    via Django admin. Putting this in post_save means the context is always
    filled regardless of the save path.

    Skips if context is already set, or if this save was itself triggered by
    this handler (update_fields=['context'] guard prevents infinite loop).
    """
    if update_fields and 'context' in update_fields:
        return

    if instance.context_id is not None:
        return

    context = None

    if instance.focus_session_id:
        context = instance.focus_session.context
    elif instance.transaction_id:
        context = instance.transaction.context
    elif instance.task_id:
        context = instance.task.context
    elif instance.meeting_id:
        # Meeting uses job_context, not context, as the FK name.
        context = instance.meeting.job_context

    if context is not None:
        instance.context = context
        instance.save(update_fields=['context'])
        logger.debug('mood.signals: set context=%s on mood pk=%d from source', context.slug, instance.pk)
