from decimal import Decimal

from rest_framework import serializers

from finance.models import (
    CashDrop,
    Debt,
    Envelope,
    FinanceAnalysis,
    FinanceCycle,
    FinanceGoal,
    FinancePinConfig,
    FinanceTriggerEvent,
    FinancialCommitment,
    IncomeSource,
    InterContextTransfer,
    PreSpentLedger,
    RegulationSubstitute,
    RunwaySnapshot,
    SocialContextOption,
    StatementImport,
    Transaction,
)
from finance.services.envelopes import remaining, spent, telescoping_check


class EnvelopeSerializer(serializers.ModelSerializer):
    spent_kes = serializers.SerializerMethodField()
    remaining_kes = serializers.SerializerMethodField()
    context_slug = serializers.SerializerMethodField()
    telescoping_notice = serializers.SerializerMethodField()

    class Meta:
        model = Envelope
        fields = [
            'id', 'name', 'category', 'allocated_kes', 'is_fixed',
            'rollover_behaviour', 'priority', 'commitment',
            'spent_kes', 'remaining_kes', 'context_slug', 'telescoping_notice',
        ]
        read_only_fields = ['id', 'spent_kes', 'remaining_kes', 'context_slug', 'telescoping_notice']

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
            'envelope_name': notice.envelope_name,
            'days_remaining_in_cycle': notice.days_remaining_in_cycle,
            'projected_days_until_depletion': notice.projected_days_until_depletion,
            'message': notice.message,
        }


class IncomeSourceSerializer(serializers.ModelSerializer):
    class Meta:
        model = IncomeSource
        fields = ['id', 'label', 'slug', 'is_active']
        read_only_fields = ['id']


class SocialContextOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = SocialContextOption
        fields = ['id', 'label', 'slug', 'is_active']
        read_only_fields = ['id']


class FinancialCommitmentSerializer(serializers.ModelSerializer):
    lifetime_paid_kes = serializers.SerializerMethodField()

    class Meta:
        model = FinancialCommitment
        fields = [
            'id', 'name', 'kind', 'envelope_category', 'monthly_amount_kes',
            'total_amount_kes', 'start_date', 'end_date', 'status',
            'priority', 'is_fixed', 'rollover_behaviour', 'notes', 'context',
            'lifetime_paid_kes',
        ]
        read_only_fields = ['id', 'lifetime_paid_kes']

    def get_lifetime_paid_kes(self, obj: FinancialCommitment):
        total = Decimal('0')
        for env in obj.envelopes.all():
            total += spent(env)
        return str(total)

    def validate(self, attrs):
        kind = attrs.get('kind') or getattr(self.instance, 'kind', None)
        total = attrs.get('total_amount_kes', getattr(self.instance, 'total_amount_kes', None))
        if kind == 'capped' and total in (None, ''):
            raise serializers.ValidationError(
                {'total_amount_kes': 'Capped commitments require a total amount.'}
            )
        return attrs

class FinanceCycleSerializer(serializers.ModelSerializer):
    envelopes = EnvelopeSerializer(many=True, read_only=True)
    day_of_cycle = serializers.SerializerMethodField()

    class Meta:
        model = FinanceCycle
        fields = [
            'id', 'cycle_start_date', 'cycle_end_date', 'status',
            'opening_balance_kes', 'expected_income_kes', 'actual_income_kes',
            'closed_at', 'close_summary', 'envelopes', 'day_of_cycle',
        ]
        read_only_fields = ['id', 'closed_at', 'close_summary']

    def get_day_of_cycle(self, obj):
        from datetime import date
        return (date.today() - obj.cycle_start_date).days + 1


class FinanceCycleWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = FinanceCycle
        fields = ['cycle_start_date', 'expected_income_kes', 'opening_balance_kes']


class TransactionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Transaction
        fields = [
            'id', 'cycle', 'envelope', 'context', 'direction', 'status',
            'amount_kes', 'occurred_at', 'payment_method',
            'counterparty', 'counterparty_contact', 'note',
            'location_class', 'alcohol_involved', 'social_context', 'mood',
            'income_source', 'is_cash_advance', 'debt', 'pair_id',
            'source', 'confidence', 'raw_capture_text', 'is_reviewed',
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']


class TransactionCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Transaction
        fields = [
            'envelope', 'context', 'direction', 'status',
            'amount_kes', 'occurred_at', 'payment_method',
            'counterparty', 'counterparty_contact', 'note',
            'location_class', 'alcohol_involved', 'social_context', 'mood',
            'income_source', 'is_cash_advance', 'debt', 'pair_id',
        ]

    def validate(self, attrs):
        payment = attrs.get('payment_method')
        is_advance = attrs.get('is_cash_advance', False)
        if is_advance and payment and payment not in ('credit_card',):
            raise serializers.ValidationError(
                {'is_cash_advance': 'Cash advance flag only applies to credit_card transactions.'}
            )
        direction = attrs.get('direction')
        income_source = attrs.get('income_source', '')
        if income_source and direction != 'in':
            raise serializers.ValidationError(
                {'income_source': 'income_source can only be set when direction=in.'}
            )
        return attrs


class DebtSerializer(serializers.ModelSerializer):
    class Meta:
        model = Debt
        fields = [
            'id', 'name', 'kind', 'principal_kes', 'current_balance_kes',
            'interest_rate_monthly', 'minimum_payment_kes', 'auto_cleared_on_day',
            'strategic_payoff_target', 'status',
        ]
        read_only_fields = ['id']


class PreSpentLedgerSerializer(serializers.ModelSerializer):
    class Meta:
        model = PreSpentLedger
        fields = [
            'id', 'promised_to', 'promised_to_label', 'context', 'amount_kes', 'promised_at',
            'due_on', 'context_tag', 'alcohol_involved', 'cooldown_state',
            'cooldown_review_on', 'linked_transaction', 'note',
        ]
        read_only_fields = ['id', 'cooldown_state', 'cooldown_review_on', 'linked_transaction']


class RunwaySnapshotSerializer(serializers.ModelSerializer):
    class Meta:
        model = RunwaySnapshot
        fields = [
            'snapshot_date', 'days_elapsed_in_cycle', 'days_remaining_in_cycle',
            'total_spent_kes', 'total_income_received_kes', 'rolling_3d_burn_kes',
            'projected_depletion_date', 'days_of_runway', 'risk_state',
        ]


class RegulationSubstituteSerializer(serializers.ModelSerializer):
    class Meta:
        model = RegulationSubstitute
        fields = [
            'id', 'name', 'category', 'cost_type', 'amount_kes',
            'channels_closed', 'status', 'purchased_on', 'notes',
        ]
        read_only_fields = ['id']


class FinanceGoalSerializer(serializers.ModelSerializer):
    class Meta:
        model = FinanceGoal
        fields = [
            'id', 'name', 'direction', 'target_amount_kes', 'target_hours_weekly',
            'target_date', 'boss_level', 'status',
        ]
        read_only_fields = ['id']


class PinUnlockSerializer(serializers.Serializer):
    pin = serializers.CharField(min_length=4, max_length=6)


class PinSetSerializer(serializers.Serializer):
    pin = serializers.CharField(min_length=4, max_length=6)


class InterContextTransferSerializer(serializers.ModelSerializer):
    class Meta:
        model = InterContextTransfer
        fields = [
            'id', 'from_context', 'to_context', 'amount_kes', 'occurred_at',
            'reason', 'expected_return_on', 'returned', 'returned_on',
        ]
        read_only_fields = ['id']


class StatementImportSerializer(serializers.ModelSerializer):
    class Meta:
        model = StatementImport
        fields = [
            'id', 'source', 'uploaded_at', 'rows_parsed', 'rows_accepted',
            'rows_flagged', 'status',
        ]
        read_only_fields = ['id', 'uploaded_at', 'rows_parsed', 'rows_accepted', 'rows_flagged']


class FinanceSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = FinancePinConfig
        fields = ['default_context']


class FinanceAnalysisSerializer(serializers.ModelSerializer):
    context_slug = serializers.CharField(source='context.slug', read_only=True)
    context_name = serializers.CharField(source='context.name', read_only=True)
    context_color = serializers.CharField(source='context.color_hex', read_only=True)

    class Meta:
        model = FinanceAnalysis
        fields = [
            'id', 'kind', 'context', 'context_slug', 'context_name', 'context_color',
            'period_start', 'period_end', 'status', 'retry_count',
            'summary', 'body_md', 'model_used', 'cost_usd', 'error_detail',
            'created_at', 'completed_at',
        ]
        read_only_fields = fields
