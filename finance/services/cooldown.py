from datetime import date
from typing import TYPE_CHECKING

from django.contrib.auth import get_user_model
from django.utils import timezone

from finance.models import (
    CooldownState,
    PreSpentLedger,
    Transaction,
    TransactionDirection,
    TransactionStatus,
)

if TYPE_CHECKING:
    from django.contrib.auth.models import AbstractUser

User = get_user_model()


def surface_today(user) -> list[PreSpentLedger]:
    today = date.today()
    return list(
        PreSpentLedger.objects.filter(
            user=user,
            cooldown_state=CooldownState.IN_REVIEW,
            cooldown_review_on__lte=today,
        ).order_by('cooldown_review_on')
    )


def honour(prespent: PreSpentLedger) -> Transaction | None:
    from finance.services.cycle import current_cycle

    cycle = current_cycle(prespent.user)
    if not cycle:
        return None

    tx = Transaction.objects.create(
        cycle=cycle,
        context=prespent.context,
        direction=TransactionDirection.OUT,
        status=TransactionStatus.PAID,
        amount_kes=prespent.amount_kes,
        occurred_at=timezone.now(),
        counterparty=prespent.promised_to_label or str(prespent.promised_to or ''),
        counterparty_contact=prespent.promised_to,
        note=f'Honour of promise: {prespent.note}',
        source='manual',
        is_reviewed=True,
    )
    prespent.cooldown_state = CooldownState.HONOURED
    prespent.linked_transaction = tx
    prespent.save(update_fields=['cooldown_state', 'linked_transaction'])
    return tx


def cancel(prespent: PreSpentLedger, mode: str = 'soft') -> str | None:
    if mode == 'soft':
        prespent.cooldown_state = CooldownState.SOFT_CANCELLED
        prespent.save(update_fields=['cooldown_state'])
        name = prespent.promised_to_label or (str(prespent.promised_to) if prespent.promised_to else 'them')
        draft = (
            f"Hey {name}, I have been meaning to say this. "
            f"I am not going to be able to do the {prespent.amount_kes} KES this time. "
            f"I am sorry for the inconvenience."
        )
        return draft
    else:
        prespent.cooldown_state = CooldownState.CANCELLED
        prespent.save(update_fields=['cooldown_state'])
        return None
