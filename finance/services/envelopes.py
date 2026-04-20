from dataclasses import dataclass
from decimal import Decimal

from django.db.models import Sum

from finance.models import Envelope, Transaction, TransactionDirection, TransactionStatus


def spent(envelope: Envelope) -> Decimal:
    """Sum of settled outflows from an envelope. Excludes PENDING and VOIDED."""
    result = (
        Transaction.objects.filter(
            envelope=envelope,
            direction=TransactionDirection.OUT,
            status=TransactionStatus.PAID,
        ).aggregate(total=Sum('amount_kes'))['total']
        or Decimal('0')
    )
    return result


def remaining(envelope: Envelope) -> Decimal:
    return envelope.allocated_kes - spent(envelope)


@dataclass
class TelescopingNotice:
    envelope_name: str
    days_remaining_in_cycle: int
    projected_days_until_depletion: float
    message: str


def telescoping_check(envelope: Envelope) -> TelescopingNotice | None:
    from datetime import date

    today = date.today()
    cycle = envelope.cycle
    days_remaining = (cycle.cycle_end_date - today).days

    if days_remaining <= 0:
        return None

    from datetime import timedelta
    # Keep a true 3-day inclusive window: today plus the prior 2 calendar days.
    rolling_start = today - timedelta(days=2)
    rolling_3d = (
        Transaction.objects.filter(
            envelope=envelope,
            direction=TransactionDirection.OUT,
            status=TransactionStatus.PAID,
            occurred_at__date__gte=rolling_start,
            occurred_at__date__lte=today,
        ).aggregate(total=Sum('amount_kes'))['total']
        or Decimal('0')
    )

    if rolling_3d == 0:
        return None

    daily_burn = rolling_3d / 3
    rem = remaining(envelope)

    if rem <= 0:
        projected_days = 0.0
    else:
        projected_days = float(rem / daily_burn)

    if projected_days < days_remaining:
        return TelescopingNotice(
            envelope_name=envelope.name,
            days_remaining_in_cycle=days_remaining,
            projected_days_until_depletion=round(projected_days, 1),
            message=(
                f'{envelope.name} envelope, {round(projected_days, 1)} days remaining at current pace, '
                f'{days_remaining} days left in cycle.'
            ),
        )

    return None
