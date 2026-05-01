from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import (
    CashDrop,
    CooldownState,
    PaymentMethod,
    PreSpentLedger,
    Transaction,
    TransactionDirection,
    TransactionStatus,
    LocationClass,
    TriggerKind,
)


@receiver(post_save, sender=Transaction)
def on_transaction_saved(sender, instance: Transaction, created, **kwargs):
    # Mood rows come from the capture handler, not a post-save signal. See opus-mood.md locked decision 3.
    if not created:
        return

    from datetime import date as _date
    from django.core.cache import cache
    from .tasks import redispatch_daily_for_date

    transaction_date = instance.occurred_at.date()
    if transaction_date != _date.today():
        lock_key = f'finance:daily_rerun:{instance.cycle.user_id}:{transaction_date.isoformat()}'
        if cache.add(lock_key, '1', timeout=660):
            redispatch_daily_for_date.apply_async(
                args=[instance.cycle.user_id, transaction_date.isoformat()],
                countdown=600,
            )

    if instance.status != TransactionStatus.PAID:
        return

    from .models import FinanceTriggerEvent

    if instance.alcohol_involved and instance.location_class == LocationClass.OUT_OF_HOME:
        FinanceTriggerEvent.objects.create(
            user=instance.cycle.user,
            kind=TriggerKind.SPATIAL_ALCOHOL_OUT,
            evidence={
                'transaction_id': instance.pk,
                'amount_kes': str(instance.amount_kes),
                'occurred_at': str(instance.occurred_at),
                'counterparty': instance.counterparty,
                'social_context': instance.social_context,
            },
        )

    if (
        instance.is_cash_advance
        and instance.payment_method == PaymentMethod.CREDIT_CARD
        and instance.direction == TransactionDirection.OUT
    ):
        from .models import FinanceTriggerEvent
        FinanceTriggerEvent.objects.create(
            user=instance.cycle.user,
            kind=TriggerKind.CASH_ADVANCE_TAX,
            evidence={
                'transaction_id': instance.pk,
                'cash_advance_kes': str(instance.amount_kes),
                'fee_estimate_kes': str(round(float(instance.amount_kes) * 0.16, 2)),
            },
        )

    if instance.debt_id and instance.direction == TransactionDirection.OUT:
        from .services.debt import apply_repayment
        apply_repayment(instance.debt, instance.amount_kes)


@receiver(post_save, sender=PreSpentLedger)
def on_prespent_saved(sender, instance, created, **kwargs):
    if not created:
        return

    from datetime import timedelta

    if instance.alcohol_involved and instance.context_tag == 'drunk_promise':
        review_date = instance.promised_at.date() + timedelta(days=7)
    else:
        review_date = instance.promised_at.date() + timedelta(days=1)

    PreSpentLedger.objects.filter(pk=instance.pk).update(
        cooldown_state=CooldownState.IN_REVIEW,
        cooldown_review_on=review_date,
    )


@receiver(post_save, sender=CashDrop)
def on_cash_drop_dropped(sender, instance, **kwargs):
    if instance.status != 'dropped' or instance.linked_transaction_id:
        return

    if not instance.dropped_on:
        return

    from django.utils import timezone
    from datetime import datetime

    tx = Transaction.objects.create(
        cycle=instance.cycle,
        direction=TransactionDirection.OUT,
        status=TransactionStatus.PAID,
        amount_kes=instance.amount_kes,
        occurred_at=timezone.make_aware(
            datetime.combine(instance.dropped_on, datetime.min.time())
        ),
        payment_method=PaymentMethod.CASH,
        counterparty=str(instance.recipient),
        note=f'Household cash drop week {instance.week_index}',
        source='manual',
        is_reviewed=True,
    )
    CashDrop.objects.filter(pk=instance.pk).update(linked_transaction=tx)
