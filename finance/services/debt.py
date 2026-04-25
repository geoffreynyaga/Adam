from decimal import Decimal

from finance.models import Debt, DebtStatus


def apply_repayment(debt: Debt, amount_kes: Decimal) -> None:
    new_balance = max(debt.current_balance_kes - amount_kes, Decimal('0'))
    new_status = DebtStatus.PAID_OFF if new_balance == Decimal('0') else debt.status
    Debt.objects.filter(pk=debt.pk).update(
        current_balance_kes=new_balance,
        status=new_status,
    )
