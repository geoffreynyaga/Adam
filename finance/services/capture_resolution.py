from core.models import JobContext
from finance.models import (
    Debt,
    DebtStatus,
    Envelope,
    FinanceTriggerEvent,
    IncomeSource,
    LocationClass,
    PaymentMethod,
    PreSpentContext,
    SocialContextOption,
    TransactionDirection,
    TriggerKind,
)
from people.models import Contact


def normalize_label(text: str) -> str:
    return " ".join("".join(ch.lower() if ch.isalnum() else " " for ch in text).split())


def resolve_envelope(user, cycle, envelope_name: str | None):
    if not cycle or not envelope_name:
        return None

    needle = normalize_label(envelope_name)
    if not needle:
        return None

    envelopes = list(Envelope.objects.filter(cycle=cycle, cycle__user=user))
    for envelope in envelopes:
        if normalize_label(envelope.name) == needle:
            return envelope

    for envelope in envelopes:
        haystack = normalize_label(f"{envelope.name} {envelope.category}")
        if needle in haystack or haystack in needle:
            return envelope

    return None


def resolve_income_source(user, slug: str | None) -> str:
    if not slug:
        return ""
    match = IncomeSource.objects.filter(user=user, slug=slug, is_active=True).first()
    return match.slug if match else ""


def resolve_contact(user, counterparty: str | None):
    if not counterparty:
        return None
    from django.db.models import Q

    base_qs = Contact.objects.filter(
        Q(created_by=user) | Q(created_by__isnull=True), is_active=True
    )

    handle = counterparty.lstrip("@").strip()
    if handle:
        contact = base_qs.filter(handle__iexact=handle).first()
        if contact:
            return contact

    contact = base_qs.filter(full_name__iexact=counterparty.strip()).first()
    if contact:
        return contact

    needle = handle.lower()
    if needle:
        for contact in base_qs.exclude(aliases=""):
            if needle in contact.parsed_aliases():
                return contact

    return None


def resolve_contact_from_output(user, claude_output: dict, confidence: float):
    handle = str(claude_output.get("counterparty_handle") or "").strip()
    if handle:
        contact = resolve_contact(user, handle)
        if contact:
            return contact
    promissory = claude_output.get("promised_to") or claude_output.get("counterparty")
    return resolve_contact(user, promissory)


def promised_to_label(
    raw_promised_to: str | None, fallback_counterparty: str | None, resolved_contact
) -> str:
    if resolved_contact:
        return str(resolved_contact)

    candidate = str(raw_promised_to or fallback_counterparty or "").strip()
    if candidate.startswith("@"):
        candidate = candidate[1:].strip()
    return candidate


def resolve_social_context(user, slug: str | None) -> str:
    if not slug:
        return ""
    match = SocialContextOption.objects.filter(user=user, slug=slug, is_active=True).first()
    return match.slug if match else ""


def resolve_trigger_kinds(raw_trigger_kinds) -> list[str]:
    if not isinstance(raw_trigger_kinds, list):
        return []
    allowed = {choice for choice, _ in TriggerKind.choices}
    resolved: list[str] = []
    for item in raw_trigger_kinds:
        if not isinstance(item, str):
            continue
        slug = item.strip()
        if slug in allowed and slug not in resolved:
            resolved.append(slug)
    return resolved


def resolve_prespent_context_tag(raw_value: str | None, alcohol_involved: bool) -> str:
    allowed = {choice for choice, _ in PreSpentContext.choices}
    value = (raw_value or "").strip()
    if value in allowed:
        return value
    if alcohol_involved:
        return PreSpentContext.DRUNK_PROMISE
    return PreSpentContext.SOBER_PROMISE


def resolve_context_from_output(claude_output, resolved_envelope, job_context_slug):
    claude_context_slug = claude_output.get("context_slug", "").strip()
    if claude_context_slug:
        return JobContext.objects.filter(slug=claude_context_slug).first()
    if resolved_envelope and resolved_envelope.commitment_id:
        env = (
            Envelope.objects.select_related("commitment__context")
            .filter(pk=resolved_envelope.pk)
            .first()
        )
        ctx = env.commitment.context if env and env.commitment else None
        return ctx or JobContext.objects.filter(slug=job_context_slug).first()
    return JobContext.objects.filter(slug=job_context_slug).first()


def debt_info(user, claude_output):
    debt_action = None
    new_debt_data = None
    resolved_debt = None
    warnings = []

    new_debt_raw = claude_output.get("new_debt")
    debt_id = claude_output.get("debt_id")

    if new_debt_raw and isinstance(new_debt_raw, dict):
        debt_action = "new_debt"
        new_debt_data = {
            "name": str(new_debt_raw.get("name", "")),
            "kind": str(new_debt_raw.get("kind", "mobile")),
            "amount_kes": str(claude_output.get("amount_kes", "0")),
        }
    elif debt_id:
        debt_action = "repayment"
        obj = Debt.objects.filter(pk=debt_id, user=user, status=DebtStatus.ACTIVE).first()
        if obj:
            resolved_debt = {
                "id": obj.pk,
                "name": obj.name,
                "kind": obj.kind,
                "current_balance_kes": str(obj.current_balance_kes),
            }
        else:
            warnings.append(
                "Could not find that debt. Select from the list or confirm without linking."
            )

    return debt_action, new_debt_data, resolved_debt, warnings


def create_capture_trigger_events(user, tx, raw: str, trigger_kinds: list[str]) -> None:
    for kind in trigger_kinds:
        if (
            kind == TriggerKind.SPATIAL_ALCOHOL_OUT
            and tx.alcohol_involved
            and tx.location_class == LocationClass.OUT_OF_HOME
        ):
            continue
        if (
            kind == TriggerKind.CASH_ADVANCE_TAX
            and tx.is_cash_advance
            and tx.payment_method == PaymentMethod.CREDIT_CARD
            and tx.direction == TransactionDirection.OUT
        ):
            continue

        FinanceTriggerEvent.objects.create(
            user=user,
            kind=kind,
            evidence={
                "transaction_id": tx.pk,
                "source": "capture_agent",
                "raw_capture_text": raw,
                "amount_kes": str(tx.amount_kes),
                "occurred_at": tx.occurred_at.isoformat(),
                "counterparty": tx.counterparty,
                "note": tx.note,
            },
        )
