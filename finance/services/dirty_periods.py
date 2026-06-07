import logging
from datetime import date, timedelta

from django.core.cache import cache

logger = logging.getLogger(__name__)

_AGGREGATOR_LOCK_KEY = "finance:dirty_period_aggregator_scheduled"
_AGGREGATOR_LOCK_TTL = 60 * 25  # 25 min — shorter than countdown so a second batch re-arms


def mark_dirty_periods(user, transaction, cycle) -> None:
    """Mark daily/weekly/monthly dirty for a saved transaction.

    Called after a transaction is committed to DB. Skipped if the transaction
    has no context (context is nullable on Transaction).

    After marking, schedules the aggregator task once per 25-minute window
    using a cache lock so a batch of N saves does not enqueue N aggregator runs.
    """
    from finance.models import (
        FinanceAnalysisDirtyPeriod,
        FinanceAnalysisDirtyPeriodStatus,
        FinanceAnalysisKind,
    )

    context = transaction.context
    if context is None:
        return

    tx_date: date = transaction.occurred_at.date()

    days_since_monday = tx_date.weekday()
    week_start = tx_date - timedelta(days=days_since_monday)
    week_end = week_start + timedelta(days=6)

    periods = [
        (FinanceAnalysisKind.DAILY, tx_date, tx_date),
        (FinanceAnalysisKind.WEEKLY, week_start, week_end),
    ]
    if cycle:
        periods.append((FinanceAnalysisKind.MONTHLY, cycle.cycle_start_date, cycle.cycle_end_date))

    for kind, period_start, period_end in periods:
        FinanceAnalysisDirtyPeriod.objects.update_or_create(
            user=user,
            context=context,
            kind=kind,
            period_start=period_start,
            defaults={
                "period_end": period_end,
                "status": FinanceAnalysisDirtyPeriodStatus.PENDING,
            },
        )

    _schedule_aggregator()


def _schedule_aggregator() -> None:
    """Enqueue process_dirty_periods once per 25-min window."""
    if cache.add(_AGGREGATOR_LOCK_KEY, "1", timeout=_AGGREGATOR_LOCK_TTL):
        from finance.tasks import process_dirty_periods

        process_dirty_periods.apply_async(countdown=30 * 60)
        logger.debug("finance: scheduled dirty-period aggregator in 30 min")
