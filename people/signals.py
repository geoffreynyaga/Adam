"""
people/signals.py -- Auto-create a People page when a Contact is created.

Writes notes/<email>/<context_folder>/People/<handle>/index.md via default_storage.
Contacts are grouped under their job context folder, not at the vault root.
Skips if the contact has no context or its context has no notes_folder set.
"""

import logging
import textwrap
from datetime import date

from django.db.models.signals import post_save
from django.dispatch import receiver

from people.models import Contact

logger = logging.getLogger(__name__)

PEOPLE_PAGE_TEMPLATE = textwrap.dedent("""\
    ---
    title: "{full_name}"
    type: people_page
    handle: {handle}
    created: {created_date}
    tags: []
    related: []
    ---

    # {full_name}

    ## Context


    ## Notes


    ## Interactions

    <!-- Auto-appended by ADAM when tasks involving this person are completed -->
""")

MEETINGS_TEMPLATE = textwrap.dedent("""\
    ---
    title: "{full_name} - Meetings"
    type: meetings_log
    handle: {handle}
    created: {created_date}
    related:
      - "[[index]]"
    ---

    # {full_name} - Meetings

    <!-- Append 1-on-1 meeting notes below. Format: ## YYYY-MM-DD Topic -->
""")


@receiver(post_save, sender=Contact)
def create_contact_page(sender, instance, created, **kwargs):
    if not created:
        return

    if not instance.handle:
        logger.warning(
            "signals.create_contact_page: contact pk=%s has no handle -- skipping",
            instance.pk,
        )
        return

    user = instance.created_by
    if not user:
        logger.warning(
            "signals.create_contact_page: contact pk=%s has no created_by -- skipping",
            instance.pk,
        )
        return

    ctx = instance.context
    if not ctx or not ctx.notes_folder:
        logger.warning(
            "signals.create_contact_page: contact pk=%s has no context with notes_folder set -- skipping",
            instance.pk,
        )
        return

    from core.notes import contact_prefix, write_note

    created_date = (
        instance.created_at.date().isoformat() if instance.created_at else date.today().isoformat()
    )
    prefix = contact_prefix(user, instance)
    content_fmt = PEOPLE_PAGE_TEMPLATE.format(
        full_name=instance.full_name,
        handle=instance.handle,
        created_date=created_date,
    )
    meetings_fmt = MEETINGS_TEMPLATE.format(
        full_name=instance.full_name,
        handle=instance.handle,
        created_date=created_date,
    )

    write_note(f"{prefix}/index.md", content_fmt, overwrite=False)
    write_note(f"{prefix}/meetings.md", meetings_fmt, overwrite=False)

    logger.info(
        "signals.create_contact_page: created page for contact pk=%s ctx=%s at %s",
        instance.pk,
        ctx.slug,
        prefix,
    )
