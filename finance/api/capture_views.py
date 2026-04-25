import logging
from datetime import date

import anthropic
from django.utils import timezone
from decouple import config
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.models import JobContext
from finance.api.serializers import PreSpentLedgerSerializer, TransactionCreateSerializer, TransactionSerializer
from finance.models import (
    Debt,
    DebtStatus,
    Envelope,
    FinanceCycle,
    FinancePinConfig,
    FinanceTriggerEvent,
    IncomeSource,
    LocationClass,
    PaymentMethod,
    PreSpentContext,
    PreSpentLedger,
    SocialContextOption,
    TransactionDirection,
    TriggerKind,
)
from finance.services import cycle as cycle_service
from intelligence.models import AIInteraction
from intelligence.tools import FINANCE_CAPTURE_TOOLS
from people.models import Contact

logger = logging.getLogger(__name__)


# The above code is defining a dictionary named `TRIGGER_GUIDANCE` in Python. This dictionary maps
# `TriggerKind` enum values to corresponding guidance messages as strings. Each enum value is
# associated with a specific guidance message that explains when to use that trigger in a note.
# SPATIAL_ALCOHOL_OUT# The above code is defining a dictionary named `TRIGGER_GUIDANCE` in Python. This dictionary maps
# `TriggerKind` enum values to corresponding guidance messages as strings. Each enum value is
# associated with a specific guidance message that explains when to use that trigger in a certain
# context. This code is providing helpful explanations for each trigger kind to assist users in
# understanding when to apply each trigger.
TRIGGER_GUIDANCE = {
    TriggerKind.SPATIAL_ALCOHOL_OUT: (
        'Use when the note clearly combines alcohol with being away from home: '
        'bar, club, drinks out, beer in town, pub ETC'
    ),
    TriggerKind.DUAL_PRESSURE: (
        'Use only when the note itself explicitly signals pressure from both jobs or contexts at once.'
    ),
    TriggerKind.TELESCOPING_ENVELOPE: (
        'Use only when the note itself explicitly says an envelope is burning too fast or about to run out.'
    ),
    TriggerKind.PHANTOM_DEBT_SETTLE: (
        'Use only when the note itself explicitly references an old debt or promise that now needs settling soon.'
    ),
    TriggerKind.PAYCHECK_DAY_MINUS_ONE: (
        'Use only when the note explicitly mentions tomorrow is payday, day-before-payday pressure, or being on the last day before salary.'
    ),
    TriggerKind.ARSENAL_FIXTURE: (
        'Use when the note clearly references watching the Arsenal match, the game, kickoff, matchday, or a football watch plan tied to spending.'
    ),
    TriggerKind.CASH_ADVANCE_TAX: (
        'Use when the note clearly describes a credit-card cash advance or a card-funded cash withdrawal/send.'
    ),
    TriggerKind.BUILDER_INACTIVE: (
        'Use only when the note explicitly says building has stalled, side projects are inactive, or builder mode is dormant.'
    ),
}


class MockFinanceToolUseBlock:
    def __init__(self, input_data):
        self.type = 'tool_use'
        self.name = 'create_transaction'
        self.input = input_data


class MockFinanceMessage:
    def __init__(self, tool_input):
        self.content = [MockFinanceToolUseBlock(tool_input)]


def _normalize(text: str) -> str:
    return ' '.join(''.join(ch.lower() if ch.isalnum() else ' ' for ch in text).split())


def _resolve_envelope(user, cycle, envelope_name: str | None):
    if not cycle or not envelope_name:
        return None

    needle = _normalize(envelope_name)
    if not needle:
        return None

    envelopes = list(Envelope.objects.filter(cycle=cycle, cycle__user=user))
    for envelope in envelopes:
        if _normalize(envelope.name) == needle:
            return envelope

    for envelope in envelopes:
        haystack = _normalize(f'{envelope.name} {envelope.category}')
        if needle in haystack or haystack in needle:
            return envelope

    return None


def _build_finance_context(user, job_context: str, cycle) -> str:
    from core.notes import load_skill

    today = date.today().isoformat()
    context_lines = [
        load_skill('expenditure_capture') or '# Expenditure Capture\nParse one finance capture into one transaction tool call.',
        f'Today: {today}',
        f'Default job context: {job_context}',
        'Use generic labels like Job A and Job B in examples or notes when needed. Do not invent real employer names.',
    ]

    if cycle:
        envelopes = list(Envelope.objects.filter(cycle=cycle, cycle__user=user).order_by('priority', 'name'))
        if envelopes:
            context_lines.append('Available envelopes in the current cycle:')
            for envelope in envelopes:
                context_lines.append(f'- {envelope.name} ({envelope.category})')

    sources = list(IncomeSource.objects.filter(user=user, is_active=True).order_by('label'))
    if sources:
        context_lines.append('Available income_source slugs (use these exact values when direction=in):')
        for src in sources:
            context_lines.append(f'- {src.slug} ({src.label})')
        context_lines.append('If direction=in but none fit, leave income_source empty.')

    social_options = list(
        SocialContextOption.objects.filter(user=user, is_active=True).order_by('label')
    )
    if social_options:
        context_lines.append('Available social_context slugs (use these exact values if signalled):')
        for opt in social_options:
            context_lines.append(f'- {opt.slug} ({opt.label})')
        context_lines.append('If the note does not clearly signal a social context, leave social_context empty.')

    context_lines.append('Available trigger kinds (only use when directly evidenced by the capture note):')
    for trigger_kind, guidance in TriggerKind.choices:
        context_lines.append(f'- {trigger_kind}: {TRIGGER_GUIDANCE[trigger_kind]}')
    context_lines.append(
        'For system-level triggers like dual_pressure or telescoping_envelope, omit them unless the note itself explicitly says so.'
    )

    active_debts = list(Debt.objects.filter(user=user, status=DebtStatus.ACTIVE).order_by('name'))
    if active_debts:
        context_lines.append('Active debts (set debt_id when the note is a repayment towards one of these):')
        for debt in active_debts:
            context_lines.append(f'- id={debt.pk}  {debt.name}  ({debt.kind})  balance: {debt.current_balance_kes} KES')

    context_lines.append('If the note contains multiple separate money events, do not guess. Return no tool call.')
    return '\n'.join(context_lines)


def _resolve_income_source(user, slug: str | None) -> str:
    if not slug:
        return ''
    match = IncomeSource.objects.filter(user=user, slug=slug, is_active=True).first()
    return match.slug if match else ''


def _resolve_contact(user, counterparty: str | None):
    if not counterparty:
        return None
    handle = counterparty.lstrip('@').strip()
    if not handle:
        return None
    return Contact.objects.filter(handle__iexact=handle, created_by=user).first()


def _promised_to_label(raw_promised_to: str | None, fallback_counterparty: str | None, resolved_contact) -> str:
    if resolved_contact:
        return str(resolved_contact)

    candidate = str(raw_promised_to or fallback_counterparty or '').strip()
    if candidate.startswith('@'):
        candidate = candidate[1:].strip()
    return candidate


def _resolve_social_context(user, slug: str | None) -> str:
    if not slug:
        return ''
    match = SocialContextOption.objects.filter(user=user, slug=slug, is_active=True).first()
    return match.slug if match else ''


def _resolve_trigger_kinds(raw_trigger_kinds) -> list[str]:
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


def _resolve_prespent_context_tag(raw_value: str | None, alcohol_involved: bool) -> str:
    allowed = {choice for choice, _ in PreSpentContext.choices}
    value = (raw_value or '').strip()
    if value in allowed:
        return value
    if alcohol_involved:
        return PreSpentContext.DRUNK_PROMISE
    return PreSpentContext.SOBER_PROMISE


def _create_capture_trigger_events(user, tx, raw: str, trigger_kinds: list[str]) -> None:
    for kind in trigger_kinds:
        # These deterministic triggers are already emitted by post_save signals when applicable.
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
                'transaction_id': tx.pk,
                'source': 'capture_agent',
                'raw_capture_text': raw,
                'amount_kes': str(tx.amount_kes),
                'occurred_at': tx.occurred_at.isoformat(),
                'counterparty': tx.counterparty,
                'note': tx.note,
            },
        )


def _create_prespent_from_capture(
    *,
    request_user,
    raw: str,
    claude_output: dict,
    resolved_contact,
    resolved_context,
):
    alcohol_involved = bool(claude_output.get('alcohol_involved', False))
    context_tag = _resolve_prespent_context_tag(claude_output.get('prespent_context_tag'), alcohol_involved)
    promised_at = claude_output.get('occurred_at') or timezone.now().isoformat()
    promised_to_raw = claude_output.get('promised_to')
    promised_to_label = _promised_to_label(promised_to_raw, claude_output.get('counterparty'), resolved_contact)

    payload = {
        'promised_to_label': promised_to_label,
        'context': str(resolved_context.pk) if resolved_context else None,
        'amount_kes': str(claude_output.get('amount_kes')),
        'promised_at': promised_at,
        'due_on': claude_output.get('due_on') or None,
        'context_tag': context_tag,
        'alcohol_involved': alcohol_involved,
        'note': str(claude_output.get('note') or raw),
    }
    if resolved_contact:
        payload['promised_to'] = str(resolved_contact.pk)

    serializer = PreSpentLedgerSerializer(data=payload)
    if not serializer.is_valid():
        AIInteraction.objects.create(
            user=request_user,
            raw_input=raw,
            context=resolved_context,
            claude_output=claude_output,
            outcome=AIInteraction.Outcome.ERROR,
            error_detail={
                'exception': 'ValidationError',
                'message': 'Finance prespent payload failed serializer validation.',
                'errors': serializer.errors,
            },
        )
        return Response(
            {'error': 'Claude returned an invalid pre-spent promise.', 'debug': {'errors': serializer.errors}},
            status=422,
        )

    prespent = serializer.save(user=request_user)
    trigger_kinds = _resolve_trigger_kinds(claude_output.get('trigger_kinds'))

    AIInteraction.objects.create(
        user=request_user,
        raw_input=raw,
        context=resolved_context,
        claude_output=claude_output,
        confirmed_payload={
            **payload,
            'is_prespent': True,
            'trigger_kinds': trigger_kinds,
        },
        outcome=AIInteraction.Outcome.CONFIRMED,
    )

    return Response(
        {
            'capture_type': 'prespent',
            'prespent': PreSpentLedgerSerializer(prespent).data,
        },
        status=201,
    )


class TransactionCaptureView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Finance'],
        summary='Capture a finance transaction with Claude',
        description='Receives raw finance capture text, calls Claude with the finance capture tool, validates the returned payload, saves the transaction, and returns the saved row.',
    )
    def post(self, request):
        data = request.data
        raw = str(data.get('raw', '')).strip()

        # Context priority: explicit frontend pick > user's saved default > 'personal'
        frontend_context = str(data.get('job_context', '')).strip()
        if frontend_context:
            job_context_slug = frontend_context
        else:
            pin_cfg = FinancePinConfig.objects.filter(user=request.user).first()
            if pin_cfg and pin_cfg.default_context:
                job_context_slug = pin_cfg.default_context.slug
            else:
                job_context_slug = 'personal'

        cycle_id = data.get('cycle_id')

        if not raw:
            return Response({'error': 'raw text is required'}, status=400)

        cycle = None
        if cycle_id:
            cycle = FinanceCycle.objects.filter(pk=cycle_id, user=request.user).first()
        if not cycle:
            cycle = cycle_service.current_cycle(request.user)
        if not cycle:
            cycle = cycle_service.open_cycle(request.user)

        stable_context = _build_finance_context(request.user, job_context_slug, cycle)

        if config('IS_CLAUDE_TESTING', default=False, cast=bool):
            message = MockFinanceMessage({
                'amount_kes': 1000,
                'direction': 'out',
                'note': raw,
                'context_slug': job_context_slug,
                'confidence': 0.99,
            })
        else:
            try:
                client = anthropic.Anthropic(api_key=config('ANTHROPIC_API_KEY'))
                message = client.messages.create(
                    model='claude-sonnet-4-6',
                    max_tokens=1600,
                    system=[
                        {
                            'type': 'text',
                            'text': stable_context,
                            'cache_control': {'type': 'ephemeral'},
                        },
                    ],
                    tools=FINANCE_CAPTURE_TOOLS,  # type: ignore[arg-type]
                    messages=[{'role': 'user', 'content': raw}],
                )
            except anthropic.AuthenticationError as exc:
                AIInteraction.objects.create(
                    user=request.user,
                    raw_input=raw,
                    context=JobContext.objects.filter(slug=job_context_slug).first(),
                    claude_output={},
                    outcome=AIInteraction.Outcome.ERROR,
                    error_detail={'exception': 'AuthenticationError', 'message': str(exc)},
                )
                return Response({'error': 'AI service is not configured.'}, status=503)
            except anthropic.RateLimitError as exc:
                AIInteraction.objects.create(
                    user=request.user,
                    raw_input=raw,
                    context=JobContext.objects.filter(slug=job_context_slug).first(),
                    claude_output={},
                    outcome=AIInteraction.Outcome.ERROR,
                    error_detail={'exception': 'RateLimitError', 'message': str(exc)},
                )
                return Response({'error': 'AI rate limit reached. Try again in a moment.'}, status=429)
            except (anthropic.APIStatusError, anthropic.APIConnectionError) as exc:
                AIInteraction.objects.create(
                    user=request.user,
                    raw_input=raw,
                    context=JobContext.objects.filter(slug=job_context_slug).first(),
                    claude_output={},
                    outcome=AIInteraction.Outcome.ERROR,
                    error_detail={'exception': exc.__class__.__name__, 'message': str(exc)},
                )
                return Response({'error': 'Could not reach the AI service.'}, status=502)

        tool_calls = []
        for block in message.content:
            if getattr(block, 'type', None) == 'tool_use' and getattr(block, 'name', None) == 'create_transaction':
                if isinstance(block.input, dict):
                    tool_calls.append(block.input)

        if len(tool_calls) != 1:
            raw_content = [
                {'type': getattr(block, 'type', '?'), 'text': getattr(block, 'text', None)}
                for block in message.content
            ]
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw,
                context=JobContext.objects.filter(slug=job_context_slug).first(),
                claude_output={'blocks': raw_content},
                outcome=AIInteraction.Outcome.ERROR,
                error_detail={
                    'exception': 'InvalidToolCallCount',
                    'message': 'Finance capture requires exactly one create_transaction tool call.',
                    'count': len(tool_calls),
                },
            )
            return Response({'error': 'Capture one finance item at a time.'}, status=422)

        claude_output = tool_calls[0]
        confidence = float(claude_output.get('confidence', 0))
        if confidence < 0.7:
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw,
                context=JobContext.objects.filter(slug=job_context_slug).first(),
                claude_output=claude_output,
                outcome=AIInteraction.Outcome.ERROR,
                error_detail={
                    'exception': 'LowConfidence',
                    'message': 'Claude was not confident enough to auto-capture this transaction.',
                    'confidence': confidence,
                },
            )
            return Response({'error': 'That capture is ambiguous. Use the manual form or make the note more specific.'}, status=422)

        resolved_envelope = _resolve_envelope(request.user, cycle, str(claude_output.get('envelope_name') or ''))
        promissory_contact = claude_output.get('promised_to') or claude_output.get('counterparty')
        resolved_contact = _resolve_contact(request.user, promissory_contact)

        # Context priority: Claude explicit > commitment context > user default
        claude_context_slug = claude_output.get('context_slug', '').strip()
        if claude_context_slug:
            resolved_context = JobContext.objects.filter(slug=claude_context_slug).first()
        elif resolved_envelope and resolved_envelope.commitment_id:
            env_with_commitment = Envelope.objects.select_related('commitment__context').filter(pk=resolved_envelope.pk).first()
            commitment_ctx = env_with_commitment.commitment.context if env_with_commitment and env_with_commitment.commitment else None
            resolved_context = commitment_ctx or JobContext.objects.filter(slug=job_context_slug).first()
        else:
            resolved_context = JobContext.objects.filter(slug=job_context_slug).first()

        payload = {
            'direction': claude_output.get('direction', 'out'),
            'status': claude_output.get('status', 'paid'),
            'amount_kes': str(claude_output.get('amount_kes')),
            'occurred_at': claude_output.get('occurred_at') or request.data.get('occurred_at') or timezone.now().isoformat(),
            'payment_method': claude_output.get('payment_method', 'unknown'),
            'counterparty': str(claude_output.get('counterparty') or ''),
            'note': str(claude_output.get('note') or raw),
            'location_class': claude_output.get('location_class', 'unknown'),
            'alcohol_involved': bool(claude_output.get('alcohol_involved', False)),
            'social_context': _resolve_social_context(request.user, claude_output.get('social_context')),
            'mood': claude_output.get('mood', ''),
            'income_source': _resolve_income_source(request.user, claude_output.get('income_source')),
        }
        trigger_kinds = _resolve_trigger_kinds(claude_output.get('trigger_kinds'))
        is_prespent = bool(claude_output.get('is_prespent', False))
        if resolved_context:
            payload['context'] = resolved_context.pk
        if resolved_envelope and payload['direction'] == 'out':
            payload['envelope'] = resolved_envelope.pk
        if resolved_contact:
            payload['counterparty_contact'] = str(resolved_contact.pk)

        debt_id = claude_output.get('debt_id')
        resolved_debt = None
        if debt_id:
            resolved_debt = Debt.objects.filter(pk=debt_id, user=request.user, status=DebtStatus.ACTIVE).first()
        if resolved_debt:
            payload['debt'] = resolved_debt.pk

        if is_prespent:
            return _create_prespent_from_capture(
                request_user=request.user,
                raw=raw,
                claude_output=claude_output,
                resolved_contact=resolved_contact,
                resolved_context=resolved_context,
            )

        serializer = TransactionCreateSerializer(data=payload)
        if not serializer.is_valid():
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw,
                context=resolved_context,
                claude_output=claude_output,
                outcome=AIInteraction.Outcome.ERROR,
                error_detail={
                    'exception': 'ValidationError',
                    'message': 'Finance transaction payload failed serializer validation.',
                    'errors': serializer.errors,
                },
            )
            return Response({'error': 'Claude returned an invalid finance transaction.', 'debug': {'errors': serializer.errors}}, status=422)

        tx = serializer.save(
            cycle=cycle,
            source='capture',
            confidence=confidence,
            raw_capture_text=raw,
            is_reviewed=False,
        )
        _create_capture_trigger_events(request.user, tx, raw, trigger_kinds)

        AIInteraction.objects.create(
            user=request.user,
            raw_input=raw,
            context=resolved_context,
            claude_output=claude_output,
            confirmed_payload={
                **payload,
                'trigger_kinds': trigger_kinds,
            },
            outcome=AIInteraction.Outcome.CONFIRMED,
        )

        return Response(
            {
                'capture_type': 'transaction',
                'transaction': TransactionSerializer(tx).data,
            },
            status=201,
        )
