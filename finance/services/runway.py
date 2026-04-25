from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Sum

from finance.models import (
    FinanceCycle,
    RiskState,
    RunwaySnapshot,
    Transaction,
    TransactionDirection,
    TransactionStatus,
)


def compute_snapshot(cycle: FinanceCycle, snapshot_date: date) -> RunwaySnapshot:
    today = snapshot_date

    days_elapsed = (today - cycle.cycle_start_date).days
    days_remaining = max(0, (cycle.cycle_end_date - today).days)

    total_spent = (
        Transaction.objects.filter(
            cycle=cycle,
            direction=TransactionDirection.OUT,
            status=TransactionStatus.PAID,
        ).aggregate(total=Sum('amount_kes'))['total']
        or Decimal('0')
    )

    total_income = (
        Transaction.objects.filter(
            cycle=cycle,
            direction=TransactionDirection.IN,
            status=TransactionStatus.PAID,
        ).aggregate(total=Sum('amount_kes'))['total']
        or Decimal('0')
    ) + cycle.actual_income_kes

    # Keep a true 3-day inclusive window: today plus the prior 2 calendar days.
    rolling_start = today - timedelta(days=2)
    rolling_3d = (
        Transaction.objects.filter(
            cycle=cycle,
            direction=TransactionDirection.OUT,
            status=TransactionStatus.PAID,
            occurred_at__date__gte=rolling_start,
            occurred_at__date__lte=today,
        ).aggregate(total=Sum('amount_kes'))['total']
        or Decimal('0')
    )

    available = total_income - total_spent
    daily_burn = rolling_3d / 3 if rolling_3d > 0 else Decimal('0')

    if daily_burn > 0:
        days_of_runway = float(available / daily_burn)
        projected_depletion = today + timedelta(days=max(0, int(days_of_runway)))
    else:
        days_of_runway = float(days_remaining)
        projected_depletion = None

    risk_state = _compute_risk(days_of_runway, days_remaining)

    snapshot, _ = RunwaySnapshot.objects.update_or_create(
        cycle=cycle,
        snapshot_date=snapshot_date,
        defaults={
            'days_elapsed_in_cycle': days_elapsed,
            'days_remaining_in_cycle': days_remaining,
            'total_spent_kes': total_spent,
            'total_income_received_kes': total_income,
            'rolling_3d_burn_kes': rolling_3d,
            'projected_depletion_date': projected_depletion,
            'days_of_runway': Decimal(str(round(days_of_runway, 1))),
            'risk_state': risk_state,
        },
    )
    return snapshot


def _compute_risk(days_of_runway: float, days_remaining: int) -> str:
    if days_remaining <= 0:
        return RiskState.RED
    if days_of_runway >= days_remaining:
        return RiskState.SAFE
    if days_of_runway >= 0.7 * days_remaining:
        return RiskState.WATCH
    return RiskState.RED
