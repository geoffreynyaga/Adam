from decimal import Decimal

from rest_framework import serializers

from finance.models import (
    Debt,
    Envelope,
    FinanceAnalysis,
    FinanceCaptureReviewItem,
    FinanceCycle,
    FinanceGoal,
    FinancePinConfig,
    FinancialCommitment,
    IncomeSource,
    InterContextTransfer,
    InterContextTransferKind,
    PaymentMethod,
    PreSpentLedger,
    RegulationSubstitute,
    RunwaySnapshot,
    SocialContextOption,
    StatementImport,
    Transaction,
    TransactionDirection,
    TransactionSource,
    TransactionStatus,
)
from finance.services import cycle as cycle_service
from finance.services.envelopes import remaining, spent, telescoping_check
from mood.api.serializers import MoodSerializer


class EnvelopeSerializer(serializers.ModelSerializer):
    spent_kes = serializers.SerializerMethodField()
    remaining_kes = serializers.SerializerMethodField()
    context_slug = serializers.SerializerMethodField()
    telescoping_notice = serializers.SerializerMethodField()

    class Meta:
        model = Envelope
        fields = [
            "id",
            "name",
            "category",
            "allocated_kes",
            "is_fixed",
            "rollover_behaviour",
            "priority",
            "commitment",
            "spent_kes",
            "remaining_kes",
            "context_slug",
            "telescoping_notice",
        ]
        read_only_fields = [
            "id",
            "spent_kes",
            "remaining_kes",
            "context_slug",
            "telescoping_notice",
        ]

    def get_spent_kes(self, obj):
        return spent(obj)

    def get_remaining_kes(self, obj):
        return remaining(obj)

    def get_context_slug(self, obj: Envelope):
        return obj.context.slug if obj.context else None

    def get_telescoping_notice(self, obj: Envelope):
        notice = telescoping_check(obj)
        if not notice:
            return None
        return {
            "envelope_name": notice.envelope_name,
            "days_remaining_in_cycle": notice.days_remaining_in_cycle,
            "projected_days_until_depletion": notice.projected_days_until_depletion,
            "message": notice.message,
        }


class IncomeSourceSerializer(serializers.ModelSerializer):
    class Meta:
        model = IncomeSource
        fields = ["id", "label", "slug", "is_active"]
        read_only_fields = ["id"]


class SocialContextOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = SocialContextOption
        fields = ["id", "label", "slug", "is_active"]
        read_only_fields = ["id"]


class FinancialCommitmentSerializer(serializers.ModelSerializer):
    lifetime_paid_kes = serializers.SerializerMethodField()

    class Meta:
        model = FinancialCommitment
        fields = [
            "id",
            "name",
            "kind",
            "envelope_category",
            "monthly_amount_kes",
            "total_amount_kes",
            "start_date",
            "end_date",
            "status",
            "priority",
            "is_fixed",
            "rollover_behaviour",
            "notes",
            "context",
            "lifetime_paid_kes",
        ]
        read_only_fields = ["id", "lifetime_paid_kes"]

    def get_lifetime_paid_kes(self, obj: FinancialCommitment):
        total = Decimal("0")
        for env in obj.envelopes.all():
            total += spent(env)
        return str(total)

    def validate(self, attrs):
        kind = attrs.get("kind") or getattr(self.instance, "kind", None)
        total = attrs.get("total_amount_kes", getattr(self.instance, "total_amount_kes", None))
        if kind == "capped" and total in (None, ""):
            raise serializers.ValidationError(
                {"total_amount_kes": "Capped commitments require a total amount."}
            )
        return attrs


class FinanceCycleSerializer(serializers.ModelSerializer):
    envelopes = EnvelopeSerializer(many=True, read_only=True)
    day_of_cycle = serializers.SerializerMethodField()

    class Meta:
        model = FinanceCycle
        fields = [
            "id",
            "cycle_start_date",
            "cycle_end_date",
            "status",
            "opening_balance_kes",
            "expected_income_kes",
            "actual_income_kes",
            "closed_at",
            "close_summary",
            "envelopes",
            "day_of_cycle",
        ]
        read_only_fields = ["id", "closed_at", "close_summary"]

    def get_day_of_cycle(self, obj):
        from datetime import date

        return (date.today() - obj.cycle_start_date).days + 1


class FinanceCycleWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = FinanceCycle
        fields = ["cycle_start_date", "expected_income_kes", "opening_balance_kes"]


class TransactionSerializer(serializers.ModelSerializer):
    moods = MoodSerializer(many=True, read_only=True)

    class Meta:
        model = Transaction
        fields = [
            "id",
            "cycle",
            "envelope",
            "context",
            "direction",
            "status",
            "amount_kes",
            "occurred_at",
            "payment_method",
            "counterparty",
            "counterparty_contact",
            "note",
            "location_class",
            "alcohol_involved",
            "social_context",
            "mood",
            "moods",
            "income_source",
            "is_cash_advance",
            "debt",
            "pair_id",
            "source",
            "confidence",
            "raw_capture_text",
            "provider_reference",
            "is_reviewed",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class TransactionCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Transaction
        fields = [
            "envelope",
            "context",
            "direction",
            "status",
            "amount_kes",
            "occurred_at",
            "payment_method",
            "counterparty",
            "counterparty_contact",
            "note",
            "location_class",
            "alcohol_involved",
            "social_context",
            "mood",
            "income_source",
            "is_cash_advance",
            "debt",
            "pair_id",
            "provider_reference",
        ]

    def validate(self, attrs):
        payment = attrs.get("payment_method")
        is_advance = attrs.get("is_cash_advance", False)
        if is_advance and payment and payment not in ("credit_card",):
            raise serializers.ValidationError(
                {"is_cash_advance": "Cash advance flag only applies to credit_card transactions."}
            )
        direction = attrs.get("direction")
        income_source = attrs.get("income_source", "")
        if income_source and direction != "in":
            raise serializers.ValidationError(
                {"income_source": "income_source can only be set when direction=in."}
            )
        return attrs


class DebtSerializer(serializers.ModelSerializer):
    class Meta:
        model = Debt
        fields = [
            "id",
            "name",
            "kind",
            "principal_kes",
            "current_balance_kes",
            "interest_rate_monthly",
            "minimum_payment_kes",
            "auto_cleared_on_day",
            "strategic_payoff_target",
            "status",
        ]
        read_only_fields = ["id"]


class PreSpentLedgerSerializer(serializers.ModelSerializer):
    class Meta:
        model = PreSpentLedger
        fields = [
            "id",
            "promised_to",
            "promised_to_label",
            "context",
            "amount_kes",
            "promised_at",
            "due_on",
            "context_tag",
            "alcohol_involved",
            "cooldown_state",
            "cooldown_review_on",
            "linked_transaction",
            "note",
        ]
        read_only_fields = ["id", "cooldown_state", "cooldown_review_on", "linked_transaction"]


class RunwaySnapshotSerializer(serializers.ModelSerializer):
    class Meta:
        model = RunwaySnapshot
        fields = [
            "snapshot_date",
            "days_elapsed_in_cycle",
            "days_remaining_in_cycle",
            "total_spent_kes",
            "total_income_received_kes",
            "rolling_3d_burn_kes",
            "projected_depletion_date",
            "days_of_runway",
            "risk_state",
        ]


class RegulationSubstituteSerializer(serializers.ModelSerializer):
    class Meta:
        model = RegulationSubstitute
        fields = [
            "id",
            "name",
            "category",
            "cost_type",
            "amount_kes",
            "channels_closed",
            "status",
            "purchased_on",
            "notes",
        ]
        read_only_fields = ["id"]


class FinanceGoalSerializer(serializers.ModelSerializer):
    class Meta:
        model = FinanceGoal
        fields = [
            "id",
            "name",
            "direction",
            "target_amount_kes",
            "target_hours_weekly",
            "target_date",
            "boss_level",
            "status",
        ]
        read_only_fields = ["id"]


class FinanceCaptureReviewItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = FinanceCaptureReviewItem
        fields = [
            "id",
            "raw_batch_text",
            "item_text",
            "source",
            "proposed_payload",
            "reason",
            "status",
            "ai_interaction",
            "created_at",
            "reviewed_at",
        ]
        read_only_fields = fields


class PinUnlockSerializer(serializers.Serializer):
    pin = serializers.CharField(min_length=4, max_length=6)


class PinSetSerializer(serializers.Serializer):
    pin = serializers.CharField(min_length=4, max_length=6)


class InterContextTransferSerializer(serializers.ModelSerializer):
    repaid_amount_kes = serializers.SerializerMethodField()
    outstanding_amount_kes = serializers.SerializerMethodField()

    class Meta:
        model = InterContextTransfer
        fields = [
            "id",
            "transfer_kind",
            "from_context",
            "to_context",
            "amount_kes",
            "occurred_at",
            "reason",
            "returned",
            "returned_on",
            "settles_transfer",
            "repaid_amount_kes",
            "outstanding_amount_kes",
        ]
        read_only_fields = ["id"]

    def get_repaid_amount_kes(self, obj: InterContextTransfer):
        return str(obj.repaid_amount_kes)

    def get_outstanding_amount_kes(self, obj: InterContextTransfer):
        return str(obj.outstanding_amount_kes)

    def validate_occurred_at(self, value):
        # Block post-dating: a future occurred_at would otherwise force the
        # cycle service to spin up a future cycle, which breaks the UI's
        # "single open cycle" assumption.
        from datetime import timedelta

        from django.utils import timezone

        if value > timezone.now() + timedelta(minutes=1):
            raise serializers.ValidationError("Transfer date cannot be in the future.")
        return value

    def validate(self, attrs):
        request = self.context.get("request")
        transfer_kind = attrs.get(
            "transfer_kind", getattr(self.instance, "transfer_kind", InterContextTransferKind.LOAN)
        )
        from_context = attrs.get("from_context", getattr(self.instance, "from_context", None))
        to_context = attrs.get("to_context", getattr(self.instance, "to_context", None))
        settles_transfer = attrs.get(
            "settles_transfer", getattr(self.instance, "settles_transfer", None)
        )
        amount = attrs.get("amount_kes", getattr(self.instance, "amount_kes", None))

        if request and request.user.is_authenticated:
            if from_context and from_context.created_by_id != request.user.id:
                raise serializers.ValidationError(
                    {"from_context": "You can only transfer from your own contexts."}
                )
            if to_context and to_context.created_by_id != request.user.id:
                raise serializers.ValidationError(
                    {"to_context": "You can only transfer into your own contexts."}
                )
            if settles_transfer and settles_transfer.from_context.created_by_id != request.user.id:
                raise serializers.ValidationError(
                    {"settles_transfer": "You can only settle your own context transfers."}
                )

        if from_context and to_context and from_context == to_context:
            raise serializers.ValidationError(
                {"to_context": "Transfer contexts must be different."}
            )

        if transfer_kind == InterContextTransferKind.LOAN and settles_transfer is not None:
            raise serializers.ValidationError(
                {"settles_transfer": "Only repayment entries can settle an earlier transfer."}
            )

        if transfer_kind == InterContextTransferKind.REPAYMENT:
            if settles_transfer is None:
                raise serializers.ValidationError(
                    {"settles_transfer": "Repayment entries must point to the loan they settle."}
                )
            if settles_transfer.transfer_kind != InterContextTransferKind.LOAN:
                raise serializers.ValidationError(
                    {"settles_transfer": "Repayments can only settle loan transfers."}
                )
            if from_context and settles_transfer.to_context_id != from_context.id:
                raise serializers.ValidationError(
                    {
                        "from_context": "Repayment must come from the context that originally borrowed the money."
                    }
                )
            if to_context and settles_transfer.from_context_id != to_context.id:
                raise serializers.ValidationError(
                    {
                        "to_context": "Repayment must go back to the context that originally lent the money."
                    }
                )
            available_to_apply = settles_transfer.outstanding_amount_kes
            if (
                self.instance
                and self.instance.transfer_kind == InterContextTransferKind.REPAYMENT
                and self.instance.settles_transfer_id == settles_transfer.id
            ):
                available_to_apply += self.instance.amount_kes
            if amount is not None and available_to_apply and amount > available_to_apply:
                raise serializers.ValidationError(
                    {
                        "amount_kes": "Repayment amount cannot exceed the remaining outstanding balance."
                    }
                )

        return attrs

    def create(self, validated_data):
        transfer = super().create(validated_data)
        self._sync_settled_loan(transfer)
        self._sync_linked_transaction(transfer)
        return transfer

    def update(self, instance, validated_data):
        transfer = super().update(instance, validated_data)
        self._sync_settled_loan(transfer)
        self._sync_linked_transaction(transfer)
        return transfer

    def _sync_settled_loan(self, transfer: InterContextTransfer) -> None:
        loan = (
            transfer.settles_transfer
            if transfer.transfer_kind == InterContextTransferKind.REPAYMENT
            else transfer
        )
        if not loan or loan.transfer_kind != InterContextTransferKind.LOAN:
            return

        outstanding = loan.outstanding_amount_kes
        loan.returned = outstanding == 0
        loan.returned_on = (
            transfer.occurred_at.date()
            if loan.returned and transfer.transfer_kind == InterContextTransferKind.REPAYMENT
            else None
        )
        loan.save(update_fields=["returned", "returned_on"])

    def _sync_linked_transaction(self, transfer: InterContextTransfer) -> None:
        user = transfer.from_context.created_by
        occurred_date = transfer.occurred_at.date()
        start = cycle_service.cycle_start_for(occurred_date)
        # Use the existing cycle for that date if it already exists; do not
        # auto-create a future cycle just because the transfer is post-dated.
        # Falling back to open_cycle() (no date arg) gives the current cycle.
        cycle = FinanceCycle.objects.filter(
            user=user, cycle_start_date=start
        ).first() or cycle_service.open_cycle(user)

        if transfer.transfer_kind == InterContextTransferKind.LOAN:
            direction = TransactionDirection.OUT
            context = transfer.from_context
            counterparty = transfer.to_context.name
            note = f"Inter-context loan to {transfer.to_context.name}. {transfer.reason}".strip()
            field_name = "linked_transaction_out"
            other_field_name = "linked_transaction_in"
        else:
            direction = TransactionDirection.IN
            context = transfer.to_context
            counterparty = transfer.from_context.name
            note = f"Inter-context repayment from {transfer.from_context.name}. {transfer.reason}".strip()
            field_name = "linked_transaction_in"
            other_field_name = "linked_transaction_out"

        linked_transaction = getattr(transfer, field_name)
        transaction_defaults = {
            "cycle": cycle,
            "context": context,
            "direction": direction,
            "status": TransactionStatus.PAID,
            "amount_kes": transfer.amount_kes,
            "occurred_at": transfer.occurred_at,
            "payment_method": PaymentMethod.BANK_TRANSFER,
            "counterparty": counterparty,
            "note": note,
            "source": TransactionSource.MANUAL,
            "is_reviewed": True,
        }

        if linked_transaction:
            for attr, value in transaction_defaults.items():
                setattr(linked_transaction, attr, value)
            linked_transaction.save()
        else:
            linked_transaction = Transaction.objects.create(**transaction_defaults)
            setattr(transfer, field_name, linked_transaction)
            transfer.save(update_fields=[field_name])

        opposite_link = getattr(transfer, other_field_name)
        if opposite_link:
            opposite_link.delete()
            setattr(transfer, other_field_name, None)
            transfer.save(update_fields=[other_field_name])


class StatementImportSerializer(serializers.ModelSerializer):
    class Meta:
        model = StatementImport
        fields = [
            "id",
            "source",
            "uploaded_at",
            "rows_parsed",
            "rows_accepted",
            "rows_flagged",
            "status",
        ]
        read_only_fields = ["id", "uploaded_at", "rows_parsed", "rows_accepted", "rows_flagged"]


class FinanceSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = FinancePinConfig
        fields = ["default_context", "default_payment_method"]


class FinanceAnalysisSerializer(serializers.ModelSerializer):
    context_slug = serializers.CharField(source="context.slug", read_only=True)
    context_name = serializers.CharField(source="context.name", read_only=True)
    context_color = serializers.CharField(source="context.color_hex", read_only=True)

    class Meta:
        model = FinanceAnalysis
        fields = [
            "id",
            "kind",
            "context",
            "context_slug",
            "context_name",
            "context_color",
            "period_start",
            "period_end",
            "status",
            "retry_count",
            "summary",
            "body_md",
            "model_used",
            "cost_usd",
            "error_detail",
            "created_at",
            "completed_at",
        ]
        read_only_fields = fields
