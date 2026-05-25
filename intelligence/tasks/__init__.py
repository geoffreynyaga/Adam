"""
intelligence/tasks/

Celery task package for the intelligence app.

Importing this package registers all tasks with Celery. The explicit
name= argument on each @shared_task matches the beat schedule entries
in settings -- do not change those names without updating the schedule.
"""

from .briefing import generate_daily_briefing
from .daily_logs import generate_daily_logs
from .link_notes import link_notes
from .note_sources import classify_note_sources
from .performance import generate_weekly_performance_analysis, record_task_performance

__all__ = [
    "classify_note_sources",
    "generate_daily_briefing",
    "generate_daily_logs",
    "generate_weekly_performance_analysis",
    "link_notes",
    "record_task_performance",
]
