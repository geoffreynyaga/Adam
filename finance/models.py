from decimal import Decimal

from django.conf import settings
from django.db import models


class CycleStatus(models.TextChoices):
    OPEN = "open", "Open"
    CLOSED = "closed", "Closed"


class EnvelopeCategory(models.TextChoices):
    FIXED = "fixed", "Fixed"
    HOUSEHOLD = "household", "Household"
    TRANSPORT = "transport", "Transport"
    FAMILY = "family", "Family"
    REGULATION = "regulation", "Regulation"
    LEISURE = "leisure", "Leisure"
    DEBT = "debt", "Debt"
    SAVINGS = "savings", "Savings"
    BUFFER = "buffer", "Buffer"


class EnvelopeRollover(models.TextChoices):
    RESET = "reset", "Reset to allocated"
    CARRY = "carry", "Carry remainder forward"
    ABSORB_BUFFER = "absorb_buffer", "Absorb into buffer"


class TransactionDirection(models.TextChoices):
    OUT = "out", "Out"
    IN = "in", "In"


class TransactionStatus(models.TextChoices):
    PAID = "paid", "Paid"
    PENDING = "pending", "Pending"
    VOIDED = "voided", "Voided"


class PaymentMethod(models.TextChoices):
    CARD = "card", "Debit Card"
    CREDIT_CARD = "credit_card", "Credit Card"
    MPESA = "mpesa", "M-Pesa"
    CASH = "cash", "Cash"
    BANK_TRANSFER = "bank_transfer", "Bank Transfer"
    UNKNOWN = "unknown", "Unknown"


class LocationClass(models.TextChoices):
    AT_HOME = "at_home", "At Home"
    OUT_OF_HOME = "out_of_home", "Out of Home"
    UNKNOWN = "unknown", "Unknown"


class MoodTag(models.TextChoices):
    HAPPY = "happy", "Happy"
    SAD = "sad", "Sad"
    ANGRY = "angry", "Angry"
    ASHAMED = "ashamed", "Ashamed"
    ANXIOUS = "anxious", "Anxious"
    GUILTY = "guilty", "Guilty"
    CELEBRATORY = "celebratory", "Celebratory"
    NEUTRAL = "neutral", "Neutral"


class TransactionSource(models.TextChoices):
    MANUAL = "manual", "Manual"
    CAPTURE = "capture", "Capture"
    CSV_MPESA = "csv_mpesa", "M-Pesa CSV"
    CSV_CARD = "csv_card", "Card CSV"
    CSV_JOB_B_TILL = "csv_job_b_till", "Job B Till CSV"


class DebtKind(models.TextChoices):
    REVOLVING = "revolving", "Revolving"
    MOBILE = "mobile", "Mobile Loan"
    FAMILY = "family", "Family"
    FRIENDS = "friends", "Friends"
    BANK_TERM = "bank_term", "Bank Term Loan"


class DebtStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    PAID_OFF = "paid_off", "Paid Off"
    CLOSED = "closed", "Closed"


class PreSpentContext(models.TextChoices):
    DRUNK_PROMISE = "drunk_promise", "Drunk Promise"
    SOBER_PROMISE = "sober_promise", "Sober Promise"
    COMMITTED_OBLIGATION = "committed_obligation", "Committed Obligation"


class CooldownState(models.TextChoices):
    NOT_APPLICABLE = "not_applicable", "Not Applicable"
    IN_REVIEW = "in_review", "In Review"
    HONOURED = "honoured", "Honoured"
    CANCELLED = "cancelled", "Cancelled"
    SOFT_CANCELLED = "soft_cancelled", "Soft Cancelled"


class SubstituteCategory(models.TextChoices):
    ENTERTAINMENT = "entertainment", "Entertainment"
    PHYSICAL = "physical", "Physical"
    CREATIVE = "creative", "Creative"
    BUILDER = "builder", "Builder"
    ENVIRONMENT = "environment", "Environment"


class SubstituteCostType(models.TextChoices):
    ONE_TIME = "one_time", "One Time"
    MONTHLY = "monthly", "Monthly"


class SubstituteStatus(models.TextChoices):
    SEEDED = "seeded", "Seeded"
    SHORTLISTED = "shortlisted", "Shortlisted"
    PURCHASED = "purchased", "Purchased"
    ACTIVE = "active", "Active"
    ABANDONED = "abandoned", "Abandoned"


class TriggerKind(models.TextChoices):
    """
    Trigger vocabulary shared by stored FinanceTriggerEvent rows and finance capture inference.

    :WARNING: If you add, rename, or remove a trigger here, you must update the capture-time
    trigger guidance and tool contract in `finance/api/capture_views.py` so Claude
    receives the same trigger list and descriptions during `transactions/capture/`.
    """

    SPATIAL_ALCOHOL_OUT = "spatial_alcohol_out", "Alcohol + Out of Home"
    DUAL_PRESSURE = "dual_pressure", "Dual Job Pressure"
    TELESCOPING_ENVELOPE = "telescoping_envelope", "Envelope Burning Fast"
    PHANTOM_DEBT_SETTLE = "phantom_debt_settle_soon", "Phantom Debt Due Soon"
    PAYCHECK_DAY_MINUS_ONE = "paycheck_day_minus_one", "Day Before Paycheck"
    ARSENAL_FIXTURE = "arsenal_fixture_weekend", "Arsenal Fixture This Weekend"
    CASH_ADVANCE_TAX = "cash_advance_tax", "Credit Card Cash Advance Fee"
    BUILDER_INACTIVE = "builder_inactive", "Builder Identity Dormant"


class InterContextTransferKind(models.TextChoices):
    LOAN = "loan", "Loan"
    REPAYMENT = "repayment", "Repayment"


class RiskState(models.TextChoices):
    SAFE = "safe", "Safe"
    WATCH = "watch", "Watch"
    RED = "red", "Red"


class GoalDirection(models.TextChoices):
    SPEND_TARGET_MONTHLY = "spend_target_monthly", "Spend Target Monthly"
    SAVE_TARGET_MONTHLY = "save_target_monthly", "Save Target Monthly"
    TIME_TARGET_WEEKLY = "time_target_weekly", "Time Target Weekly"
    ONE_TIME_BY_DATE = "one_time_by_date", "One Time by Date"


class GoalBossLevel(models.TextChoices):
    LEVEL_1 = "level_1", "Level 1"
    LEVEL_2 = "level_2", "Level 2"
    NONE = "none", "None"


class GoalStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    HIT = "hit", "Hit"
    STALLED = "stalled", "Stalled"
    DROPPED = "dropped", "Dropped"


class CashDropStatus(models.TextChoices):
    PLANNED = "planned", "Planned"
    DROPPED = "dropped", "Dropped"
    SKIPPED = "skipped", "Skipped"


class StatementSource(models.TextChoices):
    MPESA_CSV = "mpesa_csv", "M-Pesa CSV"
    CARD_CSV = "card_csv", "Card CSV"
    JOB_B_TILL_CSV = "job_b_till_csv", "Job B Till CSV"


class StatementStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    PARSED = "parsed", "Parsed"
    REVIEWED = "reviewed", "Reviewed"
    COMMITTED = "committed", "Committed"


class CommitmentKind(models.TextChoices):
    CAPPED = "capped", "Capped total (has payoff amount)"
    OPEN_ENDED = "open_ended", "Open-ended (ongoing support)"


class CommitmentStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    PAUSED = "paused", "Paused"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"


class FinanceCycle(models.Model):
    """Paycheck cycle: 25th to 24th."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="finance_cycles",
    )
    cycle_start_date = models.DateField()
    cycle_end_date = models.DateField()
    opening_balance_kes = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0"))
    expected_income_kes = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0"))
    actual_income_kes = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0"))
    status = models.CharField(max_length=10, choices=CycleStatus.choices, default=CycleStatus.OPEN)
    closed_at = models.DateTimeField(null=True, blank=True)
    close_summary = models.JSONField(
        default=dict,
        blank=True,
        help_text="Frozen aggregates at cycle close: {by_envelope, by_category, advisor_note}.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-cycle_start_date"]
        unique_together = [("user", "cycle_start_date")]

    def __str__(self):
        return f"Cycle {self.cycle_start_date} -> {self.cycle_end_date}"


class Envelope(models.Model):
    """KES allocation bucket within a cycle."""

    cycle = models.ForeignKey(FinanceCycle, on_delete=models.CASCADE, related_name="envelopes")
    commitment = models.ForeignKey(
        "finance.FinancialCommitment",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="envelopes",
        help_text="Set when this envelope is the cycle-local copy of a long-running commitment.",
    )
    context = models.ForeignKey(
        "core.JobContext",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="envelopes",
        help_text="Job context this envelope belongs to. Auto-populated from commitment.context on save.",
    )
    name = models.CharField(max_length=100)
    category = models.CharField(max_length=20, choices=EnvelopeCategory.choices)
    allocated_kes = models.DecimalField(max_digits=12, decimal_places=2)
    is_fixed = models.BooleanField(default=False)
    rollover_behaviour = models.CharField(
        max_length=20, choices=EnvelopeRollover.choices, default=EnvelopeRollover.RESET
    )
    priority = models.PositiveSmallIntegerField(default=5)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["priority", "name"]
        unique_together = [("cycle", "name")]

    def __str__(self):
        return f"{self.name} ({self.cycle})"

    def save(self, *args, **kwargs):
        if not self.context_id:
            # 1. Borrow from commitment if available.
            if self.commitment_id:
                self.context_id = self.commitment.context_id
            # 2. Fall back to the user's finance default context.
            if not self.context_id:
                try:
                    pin_cfg = self.cycle.user.financepinconfig
                    self.context_id = pin_cfg.default_context_id
                except Exception:  # nosec B110  # noqa: S110 - intentional: leave context null when config missing
                    pass
        super().save(*args, **kwargs)


class IncomeSource(models.Model):
    """User-defined inflow category (e.g. Job A salary, Job B share, refunds).

    Stored separately from the Transaction so the user can add, rename, or
    retire sources from the settings UI. Transactions store the slug.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="income_sources"
    )
    label = models.CharField(
        max_length=100,
        help_text='Display name, e.g. "Job A Salary".',
    )
    slug = models.SlugField(
        max_length=50,
        help_text="Stable identifier stored on Transaction.income_source.",
    )
    is_active = models.BooleanField(
        default=True,
        help_text="Inactive sources stay in history but are hidden from new capture flows.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["label"]
        unique_together = [("user", "slug")]

    def __str__(self):
        return self.label


class SocialContextOption(models.Model):
    """User-defined social context tag for transactions (e.g. alone, with_wife, with_client).

    Stored per user so captures can reflect the user's actual social world. Transactions
    store the slug. Starter values are seeded from
    `finance/fixtures/default_social_contexts.json`.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="social_context_options"
    )
    label = models.CharField(
        max_length=100,
        help_text='Display name, e.g. "With wife".',
    )
    slug = models.SlugField(
        max_length=30,
        help_text="Stable identifier stored on Transaction.social_context.",
    )
    is_active = models.BooleanField(
        default=True,
        help_text="Inactive options stay in history but are hidden from new capture flows.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["label"]
        unique_together = [("user", "slug")]

    def __str__(self):
        return self.label


class FinancialCommitment(models.Model):
    """Recurring, multi-cycle obligation.

    Examples: Rent, School Fees, Dad Land Loan, Grandfather Medication. Each
    active commitment auto-seeds a matching Envelope row in every new cycle
    via finance.services.cycle._seed_envelopes.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="financial_commitments"
    )
    name = models.CharField(max_length=100)
    kind = models.CharField(max_length=20, choices=CommitmentKind.choices)
    envelope_category = models.CharField(
        max_length=20,
        choices=EnvelopeCategory.choices,
        help_text="Which envelope bucket this commitment lives in each cycle.",
    )
    monthly_amount_kes = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        help_text="The KES amount allocated to this commitment per cycle.",
    )
    total_amount_kes = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Only for capped commitments: the full amount to pay over time.",
    )
    start_date = models.DateField(
        help_text="First cycle this commitment should be funded from.",
    )
    end_date = models.DateField(
        null=True,
        blank=True,
        help_text="Optional target wind-down date. Leave blank for open-ended.",
    )
    status = models.CharField(
        max_length=20, choices=CommitmentStatus.choices, default=CommitmentStatus.ACTIVE
    )
    priority = models.PositiveSmallIntegerField(
        default=2,
        help_text="1 = must pay first (rent, fees). Higher numbers = lower priority.",
    )
    is_fixed = models.BooleanField(
        default=True,
        help_text="Fixed = amount should not change cycle to cycle. Unfix for flexible commitments.",
    )
    rollover_behaviour = models.CharField(
        max_length=20, choices=EnvelopeRollover.choices, default=EnvelopeRollover.RESET
    )
    notes = models.TextField(blank=True)
    context = models.ForeignKey(
        "core.JobContext",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="commitments",
        help_text="Job context this commitment belongs to. Transactions against its envelopes will default to this context.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["priority", "name"]
        unique_together = [("user", "name")]

    def __str__(self):
        return f"{self.name} ({self.monthly_amount_kes} KES / cycle)"


class Transaction(models.Model):
    """Single spend or income event."""

    cycle = models.ForeignKey(FinanceCycle, on_delete=models.CASCADE, related_name="transactions")
    envelope = models.ForeignKey(
        Envelope, on_delete=models.SET_NULL, null=True, blank=True, related_name="transactions"
    )
    context = models.ForeignKey(
        "core.JobContext",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="transactions",
        help_text="Which job context this spend belongs to. Defaults to personal.",
    )
    direction = models.CharField(max_length=5, choices=TransactionDirection.choices)
    status = models.CharField(
        max_length=10,
        choices=TransactionStatus.choices,
        default=TransactionStatus.PAID,
        help_text='PENDING for "pay X by Friday" entries paired with a Task; PAID once settled.',
    )
    amount_kes = models.DecimalField(max_digits=12, decimal_places=2)
    occurred_at = models.DateTimeField()
    payment_method = models.CharField(
        max_length=20, choices=PaymentMethod.choices, default=PaymentMethod.UNKNOWN
    )
    counterparty = models.CharField(max_length=200, blank=True)
    counterparty_contact = models.ForeignKey(
        "people.Contact", on_delete=models.SET_NULL, null=True, blank=True
    )
    note = models.TextField(blank=True)
    location_class = models.CharField(
        max_length=20, choices=LocationClass.choices, default=LocationClass.UNKNOWN
    )
    alcohol_involved = models.BooleanField(default=False)
    social_context = models.CharField(
        max_length=30,
        blank=True,
        default="",
        help_text="Slug referencing one of the user-defined SocialContextOption rows.",
    )
    mood = models.CharField(
        max_length=20,
        choices=MoodTag.choices,
        blank=True,
        default="",
        help_text="Emotional state at the time of the transaction. Used for spend-versus-mood pattern analysis.",
    )
    income_source = models.CharField(
        max_length=50,
        blank=True,
        help_text="Slug referencing one of the user-defined IncomeSource rows. Set when direction=in.",
    )
    is_cash_advance = models.BooleanField(
        default=False,
        help_text="Credit card cash advance or M-Pesa send from card. 16% fee event.",
    )
    debt = models.ForeignKey(
        "finance.Debt",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="payments",
        help_text="Set when this transaction is a debt repayment.",
    )
    pair_id = models.UUIDField(null=True, blank=True, db_index=True)
    source = models.CharField(
        max_length=20, choices=TransactionSource.choices, default=TransactionSource.MANUAL
    )
    confidence = models.FloatField(null=True, blank=True)
    raw_capture_text = models.TextField(
        blank=True,
        help_text="Original capture phrase, when source=capture. For regression diffing.",
    )
    provider_reference = models.CharField(
        max_length=64,
        blank=True,
        db_index=True,
        help_text="External transaction reference from M-Pesa or bank SMS captures.",
    )
    is_reviewed = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-occurred_at"]
        indexes = [
            models.Index(fields=["cycle", "occurred_at"]),
            models.Index(fields=["cycle", "envelope"]),
            models.Index(fields=["cycle", "alcohol_involved", "location_class"]),
            models.Index(fields=["cycle", "status"]),
            models.Index(fields=["debt"]),
        ]

    def __str__(self):
        return f"{self.direction} {self.amount_kes} KES ({self.occurred_at.date()})"

    def save(self, *args, **kwargs):
        if self.envelope_id and self.cycle_id:
            current = (
                Envelope.objects.filter(pk=self.envelope_id).values("cycle_id", "name").first()
            )
            if current and current["cycle_id"] != self.cycle_id:
                match = Envelope.objects.filter(
                    cycle_id=self.cycle_id, name=current["name"]
                ).first()
                self.envelope = match
        super().save(*args, **kwargs)


class Debt(models.Model):
    """Revolving, mobile, family, and bank term obligations."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="debts"
    )
    name = models.CharField(max_length=100)
    kind = models.CharField(max_length=20, choices=DebtKind.choices)
    principal_kes = models.DecimalField(max_digits=12, decimal_places=2)
    current_balance_kes = models.DecimalField(max_digits=12, decimal_places=2)
    interest_rate_monthly = models.DecimalField(
        max_digits=5, decimal_places=4, default=Decimal("0")
    )
    minimum_payment_kes = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0"))
    auto_cleared_on_day = models.PositiveSmallIntegerField(null=True, blank=True)
    strategic_payoff_target = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=DebtStatus.choices, default=DebtStatus.ACTIVE)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-current_balance_kes"]

    def __str__(self):
        return f"{self.name} ({self.current_balance_kes} KES)"


class PreSpentLedger(models.Model):
    """Verbal promises before they settle as real transactions."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="prespent_items"
    )
    promised_to = models.ForeignKey(
        "people.Contact", on_delete=models.SET_NULL, null=True, blank=True
    )
    promised_to_label = models.CharField(max_length=200, blank=True)
    context = models.ForeignKey(
        "core.JobContext",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="prespent_items",
        help_text="Job context this promise belongs to.",
    )
    amount_kes = models.DecimalField(max_digits=12, decimal_places=2)
    promised_at = models.DateTimeField()
    due_on = models.DateField(null=True, blank=True)
    context_tag = models.CharField(
        max_length=30,
        choices=PreSpentContext.choices,
        help_text="Promise kind, not JobContext. Describes whether this was a drunk promise, sober promise, or committed obligation.",
    )
    alcohol_involved = models.BooleanField(default=False)
    cooldown_state = models.CharField(
        max_length=20, choices=CooldownState.choices, default=CooldownState.NOT_APPLICABLE
    )
    cooldown_review_on = models.DateField(null=True, blank=True)
    linked_transaction = models.OneToOneField(
        Transaction,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="prespent_origin",
    )
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-promised_at"]

    def save(self, *args, **kwargs):
        if self.promised_to_id and not self.promised_to_label:
            self.promised_to_label = str(self.promised_to)
        super().save(*args, **kwargs)

    def __str__(self):
        label = self.promised_to_label or (str(self.promised_to) if self.promised_to else "unknown")
        return f"{self.amount_kes} KES promised to {label}"


class InterContextTransfer(models.Model):
    """Money flowing between job contexts."""

    transfer_kind = models.CharField(
        max_length=20,
        choices=InterContextTransferKind.choices,
        default=InterContextTransferKind.LOAN,
    )
    from_context = models.ForeignKey(
        "core.JobContext", on_delete=models.PROTECT, related_name="transfers_out"
    )
    to_context = models.ForeignKey(
        "core.JobContext", on_delete=models.PROTECT, related_name="transfers_in"
    )
    amount_kes = models.DecimalField(max_digits=12, decimal_places=2)
    occurred_at = models.DateTimeField()
    reason = models.CharField(max_length=300)
    returned = models.BooleanField(default=False)
    returned_on = models.DateField(null=True, blank=True)
    settles_transfer = models.ForeignKey(
        "self", on_delete=models.SET_NULL, null=True, blank=True, related_name="repayments"
    )
    linked_transaction_out = models.OneToOneField(
        Transaction, on_delete=models.SET_NULL, null=True, blank=True, related_name="transfer_out"
    )
    linked_transaction_in = models.OneToOneField(
        Transaction, on_delete=models.SET_NULL, null=True, blank=True, related_name="transfer_in"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def repaid_amount_kes(self) -> Decimal:
        return sum((repayment.amount_kes for repayment in self.repayments.all()), Decimal("0"))

    @property
    def outstanding_amount_kes(self) -> Decimal:
        if self.transfer_kind != InterContextTransferKind.LOAN:
            return Decimal("0")
        outstanding = self.amount_kes - self.repaid_amount_kes
        return outstanding if outstanding > 0 else Decimal("0")

    def __str__(self):
        return f"{self.amount_kes} KES {self.from_context} -> {self.to_context}"


class RegulationSubstitute(models.Model):
    """At-home regulation alternatives to clubs, masseuses, out-of-home alcohol."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="regulation_substitutes"
    )
    name = models.CharField(max_length=100)
    category = models.CharField(max_length=20, choices=SubstituteCategory.choices)
    cost_type = models.CharField(max_length=20, choices=SubstituteCostType.choices)
    amount_kes = models.DecimalField(max_digits=12, decimal_places=2)
    channels_closed = models.JSONField(default=list, help_text='e.g. ["boredom", "audience"]')
    status = models.CharField(
        max_length=20, choices=SubstituteStatus.choices, default=SubstituteStatus.SEEDED
    )
    purchased_on = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["status", "name"]

    def __str__(self):
        return self.name


class FinanceTriggerEvent(models.Model):
    """Log of the signals engine firing."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="finance_trigger_events"
    )
    kind = models.CharField(max_length=40, choices=TriggerKind.choices)
    raised_at = models.DateTimeField(auto_now_add=True)
    evidence = models.JSONField(default=dict)
    actioned = models.BooleanField(default=False)
    user_response = models.TextField(blank=True)

    class Meta:
        ordering = ["-raised_at"]

    def __str__(self):
        return f"{self.kind} at {self.raised_at}"


class RunwaySnapshot(models.Model):
    """Daily runway snapshot computed lazily on first read and cached per cycle/date."""

    cycle = models.ForeignKey(
        FinanceCycle, on_delete=models.CASCADE, related_name="runway_snapshots"
    )
    snapshot_date = models.DateField()
    days_elapsed_in_cycle = models.PositiveSmallIntegerField()
    days_remaining_in_cycle = models.PositiveSmallIntegerField()
    total_spent_kes = models.DecimalField(max_digits=12, decimal_places=2)
    total_income_received_kes = models.DecimalField(max_digits=12, decimal_places=2)
    rolling_3d_burn_kes = models.DecimalField(max_digits=12, decimal_places=2)
    projected_depletion_date = models.DateField(null=True, blank=True)
    days_of_runway = models.DecimalField(max_digits=6, decimal_places=1)
    risk_state = models.CharField(max_length=10, choices=RiskState.choices, default=RiskState.SAFE)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-snapshot_date"]
        unique_together = [("cycle", "snapshot_date")]

    def __str__(self):
        return f"Runway {self.snapshot_date}: {self.days_of_runway}d ({self.risk_state})"


class FinanceGoal(models.Model):
    """Money-shaped goals linked optionally to PerformanceDimension."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="finance_goals"
    )
    name = models.CharField(max_length=200)
    direction = models.CharField(max_length=30, choices=GoalDirection.choices)
    target_amount_kes = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    target_hours_weekly = models.DecimalField(max_digits=6, decimal_places=1, null=True, blank=True)
    target_date = models.DateField(null=True, blank=True)
    boss_level = models.CharField(
        max_length=10, choices=GoalBossLevel.choices, default=GoalBossLevel.NONE
    )
    performance_dimension = models.ForeignKey(
        "intelligence.PerformanceDimension",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="finance_goals",
    )
    status = models.CharField(max_length=10, choices=GoalStatus.choices, default=GoalStatus.ACTIVE)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["boss_level", "name"]

    def __str__(self):
        return self.name


class CashDrop(models.Model):
    """Weekly household cash allocation to house help."""

    cycle = models.ForeignKey(FinanceCycle, on_delete=models.CASCADE, related_name="cash_drops")
    week_index = models.PositiveSmallIntegerField()
    amount_kes = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("7500"))
    dropped_on = models.DateField(null=True, blank=True)
    recipient = models.ForeignKey(
        "people.Contact", on_delete=models.PROTECT, related_name="cash_drops_received"
    )
    purpose = models.CharField(
        max_length=20,
        choices=[("groceries", "Groceries"), ("household", "Household"), ("mixed", "Mixed")],
        default="mixed",
    )
    linked_transaction = models.OneToOneField(
        Transaction, on_delete=models.SET_NULL, null=True, blank=True
    )
    status = models.CharField(
        max_length=10, choices=CashDropStatus.choices, default=CashDropStatus.PLANNED
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["cycle", "week_index"]
        unique_together = [("cycle", "week_index")]

    def __str__(self):
        return f"CashDrop week {self.week_index} ({self.status})"


class StatementImport(models.Model):
    """CSV batch import log."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="statement_imports"
    )
    source = models.CharField(max_length=20, choices=StatementSource.choices)
    uploaded_at = models.DateTimeField(auto_now_add=True)
    raw_file = models.FileField(upload_to="finance/statements/")
    rows_parsed = models.PositiveIntegerField(default=0)
    rows_accepted = models.PositiveIntegerField(default=0)
    rows_flagged = models.PositiveIntegerField(default=0)
    status = models.CharField(
        max_length=20, choices=StatementStatus.choices, default=StatementStatus.PENDING
    )

    class Meta:
        ordering = ["-uploaded_at"]

    def __str__(self):
        return f"{self.source} import {self.uploaded_at.date()}"


class FinanceCaptureReviewItem(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        CONFIRMED = "confirmed", "Confirmed"
        DISCARDED = "discarded", "Discarded"

    class Reason(models.TextChoices):
        LOW_CONFIDENCE = "low_confidence", "Low confidence"
        VALIDATION_ERROR = "validation_error", "Validation error"
        POSSIBLE_DUPLICATE = "possible_duplicate", "Possible duplicate"
        MISSING_REQUIRED_FIELD = "missing_required_field", "Missing required field"
        BULK_REVIEW = "bulk_review", "Bulk review"

    class Source(models.TextChoices):
        VOICE = "voice", "Voice"
        WEB = "web", "Web"
        BULK = "bulk", "Bulk"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="finance_capture_reviews"
    )
    raw_batch_text = models.TextField()
    item_text = models.TextField(blank=True)
    source = models.CharField(max_length=20, choices=Source.choices, default=Source.WEB)
    proposed_payload = models.JSONField(default=dict)
    reason = models.CharField(max_length=40, choices=Reason.choices)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    ai_interaction = models.ForeignKey(
        "intelligence.AIInteraction",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="finance_capture_review_items",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "status", "-created_at"]),
            models.Index(fields=["reason", "status"]),
        ]

    def __str__(self):
        return f"Finance capture review #{self.pk} ({self.reason})"


class FinancePinConfig(models.Model):
    """PIN gate for finance pages."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="finance_pin"
    )
    pin_hash = models.CharField(max_length=128)
    last_unlocked_at = models.DateTimeField(null=True, blank=True)
    unlock_ttl_minutes = models.PositiveSmallIntegerField(default=15)
    default_context = models.ForeignKey(
        "core.JobContext",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="finance_defaults",
        help_text="Fallback job context for all finance captures when no explicit context is signalled.",
    )
    default_payment_method = models.CharField(
        max_length=20,
        choices=PaymentMethod.choices,
        blank=True,
        default="",
        help_text="Pre-selected payment method in capture and manual transaction forms.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"FinancePin user={self.user.pk}"


class FinanceAnalysisKind(models.TextChoices):
    DAILY = "daily", "Daily"
    WEEKLY = "weekly", "Weekly"
    MONTHLY = "monthly", "Monthly"


class FinanceAnalysisStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    RUNNING = "running", "Running"
    OK = "ok", "Ok"
    FAILED = "failed", "Failed"


class FinanceAnalysis(models.Model):
    """
    AI-generated finance analysis rollup.

    One row per (user, kind, context, period_start). Daily runs at 23:50,
    weekly Sunday 23:50, monthly on cycle close (24th) at 22:00. Body is
    mirrored to media/notes/<email>/<context_slug>/Finances/<date>-<kind>.md
    so future runs can feed earlier summaries back to Claude as context.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="finance_analyses",
    )
    kind = models.CharField(max_length=10, choices=FinanceAnalysisKind.choices)
    context = models.ForeignKey(
        "core.JobContext",
        on_delete=models.CASCADE,
        related_name="finance_analyses",
    )
    period_start = models.DateField()
    period_end = models.DateField()
    status = models.CharField(
        max_length=10,
        choices=FinanceAnalysisStatus.choices,
        default=FinanceAnalysisStatus.PENDING,
    )
    retry_count = models.PositiveSmallIntegerField(default=0)
    summary = models.TextField(
        blank=True,
        help_text="One-line headline shown in the accordion header before expand.",
    )
    body_md = models.TextField(
        blank=True,
        help_text="Full markdown body. Mirrored to the file at file_path.",
    )
    file_path = models.CharField(
        max_length=500,
        blank=True,
        help_text="Relative path under MEDIA_ROOT for the markdown mirror.",
    )
    model_used = models.CharField(max_length=50, blank=True)
    cost_usd = models.DecimalField(max_digits=8, decimal_places=4, default=Decimal("0"))
    error_detail = models.JSONField(default=dict, blank=True)
    data_snapshot = models.JSONField(
        default=dict,
        blank=True,
        help_text="Serialised input fed to Claude. For audit and drift detection.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-period_start", "kind", "context_id"]
        unique_together = [("user", "kind", "context", "period_start")]
        indexes = [
            models.Index(fields=["user", "kind", "-period_start"]),
            models.Index(fields=["status"]),
        ]

    def __str__(self):
        return f"{self.kind} analysis user={self.user_id} {self.context_id} {self.period_start}"


class FinanceAnalysisDirtyPeriodStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    PROCESSED = "processed", "Processed"
    FAILED = "failed", "Failed"


class FinanceAnalysisDirtyPeriod(models.Model):
    """
    Tracks periods that need analysis regeneration after transactions are saved.

    One row per (user, context, kind, period_start). Created or reset to pending
    on each transaction save. An aggregator task processes pending rows in bulk
    so a batch of 20 transactions triggers one analysis run, not 20.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="dirty_periods",
    )
    context = models.ForeignKey(
        "core.JobContext",
        on_delete=models.CASCADE,
        related_name="dirty_periods",
    )
    kind = models.CharField(max_length=10, choices=FinanceAnalysisKind.choices)
    period_start = models.DateField()
    period_end = models.DateField()
    reason = models.CharField(max_length=50, default="transaction_saved")
    status = models.CharField(
        max_length=10,
        choices=FinanceAnalysisDirtyPeriodStatus.choices,
        default=FinanceAnalysisDirtyPeriodStatus.PENDING,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = [("user", "context", "kind", "period_start")]
        indexes = [
            models.Index(fields=["status", "created_at"]),
        ]

    def __str__(self):
        return (
            f"dirty {self.kind} user={self.user_id} context={self.context_id} {self.period_start}"
        )


# Fields to drop next PR after Mood backfill verification:
# - Transaction.mood, deprecated by locked decision 3 in opus-mood.md.


__all__ = [
    "CashDrop",
    "CashDropStatus",
    "CommitmentKind",
    "CommitmentStatus",
    "CooldownState",
    "CycleStatus",
    "Debt",
    "DebtKind",
    "DebtStatus",
    "Envelope",
    "EnvelopeCategory",
    "EnvelopeRollover",
    "FinanceAnalysis",
    "FinanceAnalysisDirtyPeriod",
    "FinanceAnalysisDirtyPeriodStatus",
    "FinanceAnalysisKind",
    "FinanceAnalysisStatus",
    "FinanceCycle",
    "FinanceGoal",
    "FinancePinConfig",
    "FinanceTriggerEvent",
    "FinancialCommitment",
    "GoalBossLevel",
    "GoalDirection",
    "GoalStatus",
    "IncomeSource",
    "InterContextTransfer",
    "LocationClass",
    "MoodTag",
    "PaymentMethod",
    "PreSpentContext",
    "PreSpentLedger",
    "RegulationSubstitute",
    "RiskState",
    "RunwaySnapshot",
    "SocialContextOption",
    "StatementImport",
    "StatementSource",
    "StatementStatus",
    "SubstituteCategory",
    "SubstituteCostType",
    "SubstituteStatus",
    "Transaction",
    "TransactionDirection",
    "TransactionSource",
    "TransactionStatus",
    "TriggerKind",
]
