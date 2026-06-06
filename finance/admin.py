from django.contrib import admin

from .models import (
    CashDrop,
    Debt,
    Envelope,
    FinanceAnalysis,
    FinanceCaptureReviewItem,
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


@admin.register(FinanceCycle)
class FinanceCycleAdmin(admin.ModelAdmin):
    list_display = [
        "user",
        "cycle_start_date",
        "cycle_end_date",
        "status",
        "actual_income_kes",
        "closed_at",
    ]
    list_filter = ["status", "user"]
    ordering = ["-cycle_start_date"]
    readonly_fields = ["close_summary", "closed_at"]


@admin.register(Envelope)
class EnvelopeAdmin(admin.ModelAdmin):
    list_display = [
        "name",
        "cycle",
        "category",
        "allocated_kes",
        "is_fixed",
        "priority",
        "commitment",
    ]
    list_filter = ["category", "is_fixed"]
    search_fields = ["name"]
    autocomplete_fields = ["commitment"]


@admin.register(IncomeSource)
class IncomeSourceAdmin(admin.ModelAdmin):
    list_display = ["label", "slug", "user", "is_active"]
    list_filter = ["is_active"]
    search_fields = ["label", "slug"]


@admin.register(SocialContextOption)
class SocialContextOptionAdmin(admin.ModelAdmin):
    list_display = ["label", "slug", "user", "is_active"]
    list_filter = ["is_active"]
    search_fields = ["label", "slug"]


@admin.register(FinancialCommitment)
class FinancialCommitmentAdmin(admin.ModelAdmin):
    list_display = [
        "name",
        "user",
        "kind",
        "envelope_category",
        "monthly_amount_kes",
        "total_amount_kes",
        "status",
        "priority",
    ]
    list_filter = ["status", "kind", "envelope_category", "is_fixed"]
    search_fields = ["name"]
    ordering = ["priority", "name"]


@admin.register(Transaction)
class TransactionAdmin(admin.ModelAdmin):
    list_display = [
        "amount_kes",
        "status",
        "counterparty",
        "payment_method",
        "direction",
        "occurred_at",
        "cycle",
        "is_reviewed",
    ]
    list_filter = [
        "direction",
        "status",
        "payment_method",
        "is_cash_advance",
        "location_class",
        "alcohol_involved",
        "mood",
        "income_source",
        "source",
        "context",
    ]
    search_fields = ["counterparty", "note", "raw_capture_text"]
    ordering = ["-occurred_at"]
    autocomplete_fields = ["envelope"]


@admin.register(Debt)
class DebtAdmin(admin.ModelAdmin):
    list_display = [
        "name",
        "user",
        "kind",
        "current_balance_kes",
        "interest_rate_monthly",
        "status",
    ]
    list_filter = ["kind", "status"]


@admin.register(PreSpentLedger)
class PreSpentLedgerAdmin(admin.ModelAdmin):
    list_display = [
        "user",
        "promised_to_label",
        "amount_kes",
        "promised_at",
        "context_tag",
        "alcohol_involved",
        "cooldown_state",
    ]
    list_filter = ["context_tag", "cooldown_state", "alcohol_involved"]


@admin.register(FinanceCaptureReviewItem)
class FinanceCaptureReviewItemAdmin(admin.ModelAdmin):
    list_display = ["user", "reason", "status", "source", "created_at", "reviewed_at"]
    list_filter = ["reason", "status", "source"]
    search_fields = ["raw_batch_text", "item_text"]
    readonly_fields = ["created_at", "reviewed_at"]


@admin.register(InterContextTransfer)
class InterContextTransferAdmin(admin.ModelAdmin):
    list_display = ["from_context", "to_context", "amount_kes", "occurred_at", "returned"]
    list_filter = ["returned"]


@admin.register(RegulationSubstitute)
class RegulationSubstituteAdmin(admin.ModelAdmin):
    list_display = ["name", "user", "category", "cost_type", "amount_kes", "status"]
    list_filter = ["category", "status", "cost_type"]


@admin.register(FinanceTriggerEvent)
class FinanceTriggerEventAdmin(admin.ModelAdmin):
    list_display = ["user", "kind", "raised_at", "actioned"]
    list_filter = ["kind", "actioned"]
    ordering = ["-raised_at"]


@admin.register(RunwaySnapshot)
class RunwaySnapshotAdmin(admin.ModelAdmin):
    list_display = ["cycle", "snapshot_date", "days_of_runway", "risk_state"]
    list_filter = ["risk_state"]
    ordering = ["-snapshot_date"]


@admin.register(FinanceGoal)
class FinanceGoalAdmin(admin.ModelAdmin):
    list_display = ["name", "user", "direction", "boss_level", "status"]
    list_filter = ["direction", "boss_level", "status"]


@admin.register(CashDrop)
class CashDropAdmin(admin.ModelAdmin):
    list_display = ["cycle", "week_index", "amount_kes", "recipient", "status", "dropped_on"]
    list_filter = ["status"]


@admin.register(StatementImport)
class StatementImportAdmin(admin.ModelAdmin):
    list_display = ["user", "source", "uploaded_at", "rows_parsed", "rows_accepted", "status"]
    list_filter = ["source", "status"]


@admin.register(FinancePinConfig)
class FinancePinConfigAdmin(admin.ModelAdmin):
    list_display = ["user", "last_unlocked_at", "unlock_ttl_minutes"]


@admin.register(FinanceAnalysis)
class FinanceAnalysisAdmin(admin.ModelAdmin):
    list_display = [
        "user",
        "kind",
        "context",
        "period_start",
        "status",
        "retry_count",
        "model_used",
        "cost_usd",
    ]
    list_filter = ["kind", "status", "context"]
    search_fields = ["summary", "body_md"]
    readonly_fields = ["created_at", "completed_at", "data_snapshot", "error_detail"]
    ordering = ["-period_start"]
