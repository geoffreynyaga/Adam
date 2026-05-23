"""
Celery task package for the mood app.

Importing this package registers mood tasks with Celery autodiscovery.
"""

from .enrich import enrich_mood

__all__ = ["enrich_mood"]
