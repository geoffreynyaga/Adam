import logging

from celery import shared_task
from django.utils import timezone

from core.notifications import emit_soft_notification
from core.notes import append_note, notes_user_root, read_note

logger = logging.getLogger(__name__)


def _mood_note_path(mood) -> str:
    return f'{notes_user_root(mood.user)}/mood/{mood.captured_at.date().isoformat()}.md'


def _mood_review_path(mood) -> str:
    return f'{notes_user_root(mood.user)}/mood/review/{mood.captured_at.date().isoformat()}.md'


def _format_mood_note_line(mood) -> str:
    score = '' if mood.score is None else mood.score
    energy = '' if mood.energy is None else mood.energy
    labels = ', '.join(mood.labels or [])
    note = (mood.note or '').strip().replace('\n', ' ')
    parts = [
        f'{timezone.localtime(mood.captured_at):%H:%M}',
        f'score={score}',
        f'energy={energy}',
        f'labels=[{labels}]',
        mood.role,
    ]
    if note:
        parts.append(note)
    return ' · '.join(parts)


def _append_note_once(relative_path: str, marker: str, line: str) -> bool:
    existing = read_note(relative_path) or ''
    if marker in existing:
        return False
    append_note(relative_path, f'{line} {marker}')
    return True


def _attach_running_focus_session(mood) -> bool:
    from focus.models import FocusSession

    if mood.focus_session_id is not None:
        return False

    if mood.role not in (mood.Role.STANDALONE, mood.Role.DURING):
        return False

    running = (
        FocusSession.objects.filter(
            user=mood.user,
            status=FocusSession.Status.RUNNING,
            started_at__lte=mood.captured_at,
            meeting__isnull=True,
        )
        .order_by('-started_at')
        .first()
    )
    if running is None:
        return False

    update_fields = ['focus_session']
    mood.focus_session = running
    if mood.role == mood.Role.STANDALONE:
        mood.role = mood.Role.DURING
        update_fields.append('role')
    mood.save(update_fields=update_fields)
    return True


def _flag_recent_transaction_candidate(mood) -> dict | None:
    from finance.models import Transaction

    if mood.transaction_id is not None:
        return None

    candidates = list(
        Transaction.objects.filter(
            cycle__user=mood.user,
            occurred_at__gte=mood.captured_at - timezone.timedelta(minutes=5),
            occurred_at__lte=mood.captured_at,
            **({'context_id': mood.context_id} if mood.context_id else {}),
        )
        .order_by('-occurred_at')[:5]
    )
    if not candidates:
        return None

    marker = f'<!-- mood-review:{mood.pk} -->'
    candidate_blob = ', '.join(
        f'tx={candidate.pk} at={timezone.localtime(candidate.occurred_at):%H:%M}'
        for candidate in candidates
    )
    ambiguity = 'ambiguous' if len(candidates) > 1 else 'candidate'
    line = (
        f'{timezone.localtime(mood.captured_at):%H:%M} · mood={mood.pk} · '
        f'{ambiguity} transaction link · {candidate_blob}'
    )
    _append_note_once(_mood_review_path(mood), marker, line)
    return {
        'candidate_ids': [candidate.pk for candidate in candidates],
        'ambiguous': len(candidates) > 1,
    }


def _soft_notification_threshold_hit(mood) -> bool:
    recent_low_count = mood.__class__.objects.filter(
        user=mood.user,
        captured_at__gte=mood.captured_at - timezone.timedelta(minutes=60),
        captured_at__lte=mood.captured_at,
        score__isnull=False,
        score__lte=2,
    ).count()
    return recent_low_count >= 3


def _emit_soft_notification_if_needed(mood) -> bool:
    if not _soft_notification_threshold_hit(mood):
        return False

    return emit_soft_notification(
        user_id=mood.user_id,
        dedupe_key=f'low-mood-hour:{mood.captured_at:%Y%m%d%H}',
        message='Things have been heavy this hour. Want to step away for 10?',
        ttl_seconds=3600,
    )


@shared_task(name='mood.enrich_mood')
def enrich_mood(mood_id: int) -> dict:
    """
    Deterministically enrich a Mood without involving an LLM.

    WHY no LLM here:
    This runs in the hot path of every mood write. The work is simple and
    mechanical: attach an obvious running session, append a note line, and
    check a low-mood threshold. An LLM here would add latency, cost, and a new
    failure mode for a path that should be cheap and boring. See locked
    decision 7 in opus-mood.md.

    WHAT happens on repeated / burst writes:
    Each mood is processed independently by primary key, and all updates are
    idempotent. Re-running the task for the same mood will not create a second
    session link, and note appends remain one line per mood row.
    """
    from mood.models import Mood

    mood = Mood.objects.select_related('user', 'focus_session').get(pk=mood_id)

    attached = _attach_running_focus_session(mood)
    note_written = _append_note_once(
        _mood_note_path(mood),
        f'<!-- mood:{mood.pk} -->',
        _format_mood_note_line(mood),
    )
    transaction_review = _flag_recent_transaction_candidate(mood)
    notified = _emit_soft_notification_if_needed(mood)

    return {
        'mood_id': mood.pk,
        'attached_focus_session': attached,
        'note_written': note_written,
        'transaction_review': transaction_review,
        'soft_notification_triggered': notified,
    }