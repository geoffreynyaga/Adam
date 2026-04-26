"""
calendar_app/tasks.py -- Celery tasks for async meeting processing.
"""

import json
import logging
import re

import anthropic
from celery import shared_task
from decouple import config

logger = logging.getLogger(__name__)

HISTORY_CHAR_LIMIT = 2000


def _split_meeting_blocks(notes_text: str) -> tuple[str, str]:
    """
    Split a notes file into the newest block and trimmed older history.

    Since notes are prepended, the first ## YYYY-MM-DD section is always the
    newest. Returns (new_block, trimmed_history) where trimmed_history is the
    preceding blocks capped at HISTORY_CHAR_LIMIT characters.
    """
    sections = re.split(r'(?=\n## \d{4}-\d{2}-\d{2})', notes_text)
    meeting_sections = [s for s in sections if re.search(r'## \d{4}-\d{2}-\d{2}', s)]

    if not meeting_sections:
        return notes_text.strip(), ''

    new_block = meeting_sections[0].strip()
    if len(meeting_sections) == 1:
        return new_block, ''

    history_raw = '\n\n'.join(s.strip() for s in meeting_sections[1:])
    trimmed = history_raw[-HISTORY_CHAR_LIMIT:] if len(history_raw) > HISTORY_CHAR_LIMIT else history_raw
    # Don't start mid-sentence after the trim
    if len(history_raw) > HISTORY_CHAR_LIMIT:
        first_newline = trimmed.find('\n')
        if first_newline > 0:
            trimmed = trimmed[first_newline + 1:]

    return new_block, trimmed


def _get_tracked_titles(meeting) -> list[str]:
    """
    Return titles of pending/approved suggestions from previous occurrences
    of the same recurring meeting (by recurrence_series_id or notes_file_path).
    """
    from calendar_app.models import MeetingSuggestion, SuggestionStatus

    qs = MeetingSuggestion.objects.filter(
        user=meeting.user,
        status__in=[SuggestionStatus.PENDING, SuggestionStatus.APPROVED],
    ).exclude(meeting=meeting)

    if meeting.recurrence_series_id:
        qs = qs.filter(meeting__recurrence_series_id=meeting.recurrence_series_id)
    elif meeting.notes_file_path:
        qs = qs.filter(meeting__notes_file_path=meeting.notes_file_path)
    else:
        return []

    return list(qs.values_list('title', flat=True)[:30])


def _build_prompt(skill: str, new_block: str, history: str, tracked: list[str]) -> str:
    parts = [skill]

    if tracked:
        bullet_list = '\n'.join(f'- {t}' for t in tracked)
        parts.append(
            f'Already tracked from previous occurrences -- do not re-suggest these:\n{bullet_list}'
        )

    if history:
        parts.append(f'Recent history (context only, do not extract from here):\n{history}')

    parts.append(f"This session's notes (extract action items from here):\n{new_block}")

    return '\n\n'.join(parts)


@shared_task(bind=True, max_retries=2, default_retry_delay=30)
def extract_meeting_suggestions(self, meeting_id: int) -> None:
    """
    Run a Claude Haiku pass over the newest meeting block and create
    MeetingSuggestion rows for any action items found.

    Passes trimmed older history and already-tracked titles so Haiku
    does not re-suggest items from previous occurrences.

    Skips silently if:
    - The meeting has no notes_file_path.
    - The notes file is empty or unreadable.
    - Suggestions already exist for this meeting instance (idempotent).
    """
    from calendar_app.models import Meeting, MeetingSuggestion
    from core.notes import load_skill, read_note

    try:
        meeting = Meeting.objects.select_related('user', 'job_context').get(pk=meeting_id)
    except Meeting.DoesNotExist:
        logger.warning('extract_meeting_suggestions: meeting pk=%s not found', meeting_id)
        return

    if not meeting.notes_file_path:
        return

    if MeetingSuggestion.objects.filter(meeting=meeting).exists():
        return

    notes_text = read_note(meeting.notes_file_path)
    if not notes_text or not notes_text.strip():
        return

    skill = load_skill('meeting_suggestion_extractor')
    if not skill:
        logger.warning('extract_meeting_suggestions: skill file missing, skipping')
        return

    api_key = str(config('ANTHROPIC_API_KEY', default=''))
    if not api_key:
        logger.error('extract_meeting_suggestions: ANTHROPIC_API_KEY not set')
        return

    new_block, history = _split_meeting_blocks(notes_text)
    tracked_titles = _get_tracked_titles(meeting)
    prompt = _build_prompt(skill, new_block, history, tracked_titles)

    client = anthropic.Anthropic(api_key=api_key)

    try:
        response = client.messages.create(
            model='claude-haiku-4-5-20251001',
            max_tokens=1024,
            messages=[{'role': 'user', 'content': prompt}],
        )
    except anthropic.APIError as exc:
        logger.error('extract_meeting_suggestions: API error for meeting pk=%s: %s', meeting_id, exc)
        raise self.retry(exc=exc)

    first_block = response.content[0] if response.content else None
    raw = first_block.text.strip() if isinstance(first_block, anthropic.types.TextBlock) else ''
    if not raw:
        return

    try:
        if raw.startswith('```'):
            raw = raw.split('```')[1]
            if raw.startswith('json'):
                raw = raw[4:]
        items = json.loads(raw.strip())
    except (json.JSONDecodeError, IndexError):
        logger.warning('extract_meeting_suggestions: could not parse JSON for meeting pk=%s: %r', meeting_id, raw[:200])
        return

    if not isinstance(items, list):
        return

    suggestions = []
    for item in items:
        if not isinstance(item, dict):
            continue
        title = str(item.get('title', '')).strip()
        if not title:
            continue
        suggestions.append(
            MeetingSuggestion(
                user=meeting.user,
                meeting=meeting,
                title=title[:255],
                description=str(item.get('description', '')).strip(),
                source_excerpt=str(item.get('source_excerpt', '')).strip(),
            )
        )

    if suggestions:
        MeetingSuggestion.objects.bulk_create(suggestions)
        logger.info(
            'extract_meeting_suggestions: created %d suggestions for meeting pk=%s',
            len(suggestions),
            meeting_id,
        )
