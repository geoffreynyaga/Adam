"""
Small notification helper for soft, server-side nudges.

This is intentionally lightweight: it debounces notification creation via the
cache so hot-path tasks can emit a signal without introducing a new model or a
request-bound UI dependency.
"""

import logging

from django.core.cache import cache

logger = logging.getLogger(__name__)


def emit_soft_notification(
    *, user_id: int, dedupe_key: str, message: str, ttl_seconds: int = 3600
) -> bool:
    """Emit a debounced soft notification.

    Returns True when this call won the debounce race and recorded the
    notification, otherwise False.
    """
    cache_key = f"soft-notification:{user_id}:{dedupe_key}"
    created = cache.add(cache_key, message, ttl_seconds)
    if created:
        logger.info("core.notifications: emitted %s", cache_key)
    return bool(created)
