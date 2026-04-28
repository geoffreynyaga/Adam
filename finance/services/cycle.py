from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model

from finance.models import (
    CommitmentStatus,
    CycleStatus,
    Envelope,
    FinanceCycle,
    FinancialCommitment,
)

User = get_user_model()


def cycle_start_for(reference_date: date) -> date:
    if reference_date.day >= 25:
        return reference_date.replace(day=25)
    month = reference_date.month - 1 or 12
    year = reference_date.year if reference_date.month > 1 else reference_date.year - 1
    return date(year, month, 25)


def cycle_end_for(start: date) -> date:
    if start.month == 12:
        return date(start.year + 1, 1, 24)
    return date(start.year, start.month + 1, 24)


def open_cycle(user: User, start_date: date | None = None) -> FinanceCycle:
    if start_date is None:
        start_date = cycle_start_for(date.today())

    end_date = cycle_end_for(start_date)

    cycle, created = FinanceCycle.objects.get_or_create(
        user=user,
        cycle_start_date=start_date,
        defaults={
            'cycle_end_date': end_date,
            'expected_income_kes': Decimal('400000'),
            'status': CycleStatus.OPEN,
        },
    )

    if created:
        _seed_envelopes(cycle)

    return cycle


def _seed_envelopes(cycle: FinanceCycle) -> None:
    """Populate a fresh cycle's envelopes.

    Commitment-backed envelopes are seeded first so their names are registered.
    Plain envelopes (no commitment link) are then copied forward from the previous
    cycle, skipping any name already claimed by a commitment envelope -- this
    prevents a UniqueConstraint collision on (cycle_id, name).
    """
    previous = (
        FinanceCycle.objects.filter(user=cycle.user, cycle_start_date__lt=cycle.cycle_start_date)
        .order_by('-cycle_start_date')
        .first()
    )

    # Seed commitment envelopes first; track the names they claim.
    commitment_names: set[str] = set()
    active_commitments = FinancialCommitment.objects.filter(
        user=cycle.user, status=CommitmentStatus.ACTIVE
    )
    for commitment in active_commitments:
        if commitment.start_date > cycle.cycle_end_date:
            continue
        if commitment.end_date and commitment.end_date < cycle.cycle_start_date:
            continue
        seed_envelope_for_commitment(cycle, commitment)
        commitment_names.add(commitment.name)

    # Copy plain envelopes forward, skipping any name already taken above.
    if previous:
        for env in previous.envelopes.filter(commitment__isnull=True):
            if env.name in commitment_names:
                continue
            Envelope.objects.create(
                cycle=cycle,
                name=env.name,
                category=env.category,
                allocated_kes=env.allocated_kes,
                is_fixed=env.is_fixed,
                rollover_behaviour=env.rollover_behaviour,
                priority=env.priority,
            )


def seed_envelope_for_commitment(cycle: FinanceCycle, commitment: FinancialCommitment) -> Envelope:
    """Upsert the cycle-local envelope that mirrors a given commitment."""
    envelope, _ = Envelope.objects.update_or_create(
        cycle=cycle,
        commitment=commitment,
        defaults={
            'name': commitment.name,
            'category': commitment.envelope_category,
            'allocated_kes': commitment.monthly_amount_kes,
            'is_fixed': commitment.is_fixed,
            'rollover_behaviour': commitment.rollover_behaviour,
            'priority': commitment.priority,
        },
    )
    return envelope


def current_cycle(user: User) -> FinanceCycle | None:
    today = date.today()
    return (
        FinanceCycle.objects.filter(
            user=user,
            status=CycleStatus.OPEN,
            cycle_start_date__lte=today,
            cycle_end_date__gte=today,
        )
        .order_by('-cycle_start_date')
        .first()
    )
