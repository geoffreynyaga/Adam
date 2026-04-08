"""
ICS import service.

Parses uploaded ICS files and upserts CalendarEvent rows using the
feed + ical_uid + recurrence_id identity rule from the spec.
"""

from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, date
from typing import Any

# Matches Google Meet, Zoom, and MS Teams join URLs embedded in descriptions.
_MEETING_URL_RE = re.compile(
    r'https://(meet\.google\.com|zoom\.us/j/|teams\.microsoft\.com/l/meetup-join)'
    r'[^\s\n<>]+'
)

from django.utils import timezone as django_timezone

from .models import CalendarEvent, CalendarFeed, CalendarImportBatch, EventContextSource


def process_ics_upload(batch: CalendarImportBatch) -> None:
    """
    Parse the uploaded ICS file in *batch* and upsert CalendarEvent rows.

    Updates batch statistics and status in place. Marks future events absent
    from this upload as is_missing_from_latest_import=True.
    """
    try:
        from icalendar import Calendar
    except ImportError as exc:
        batch.status = 'failed'
        batch.error_text = f'icalendar package not installed: {exc}'
        batch.finished_at = django_timezone.now()
        batch.save(update_fields=['status', 'error_text', 'finished_at'])
        return

    batch.status = 'running'
    batch.save(update_fields=['status'])

    feed: CalendarFeed = batch.feed
    seen_keys: set[tuple[str, str]] = set()

    created = updated = unchanged = 0

    try:
        batch.uploaded_file.seek(0)
        raw_bytes = batch.uploaded_file.read()
        cal = Calendar.from_ical(raw_bytes)

        IMPORT_HORIZON_DAYS = 7
        cutoff = batch.started_at + django_timezone.timedelta(days=IMPORT_HORIZON_DAYS)

        all_vevents = [c for c in cal.walk() if c.name == 'VEVENT']
        batch.events_seen_count = len(all_vevents)

        # Only process events that start within the 7-day horizon.
        # Recurring events generate instances far into the future that go stale
        # within a typical 3-week workplace cycle; capping prevents importing
        # phantom future occurrences that will simply be overwritten next upload.
        vevents = []
        for c in all_vevents:
            dtstart_raw = c.get('DTSTART')
            if dtstart_raw is None:
                continue
            dt = dtstart_raw.dt
            if isinstance(dt, date) and not isinstance(dt, datetime):
                from zoneinfo import ZoneInfo
                dt = datetime(dt.year, dt.month, dt.day, tzinfo=ZoneInfo('UTC'))
            if dt.tzinfo is None:
                from zoneinfo import ZoneInfo
                dt = dt.replace(tzinfo=ZoneInfo(feed.timezone or 'UTC'))
            if dt <= cutoff:
                vevents.append(c)

        for vevent in vevents:
            uid = str(vevent.get('UID', ''))
            recurrence_id_raw = vevent.get('RECURRENCE-ID')
            recurrence_id = str(recurrence_id_raw.dt) if recurrence_id_raw else ''

            if not uid:
                # Fallback fingerprint for ICS without reliable UIDs
                dtstart = vevent.get('DTSTART')
                summary = str(vevent.get('SUMMARY', ''))
                duration = str(vevent.get('DURATION', ''))
                fingerprint_src = f'{dtstart}{summary}{duration}'.encode()
                uid = hashlib.sha256(fingerprint_src).hexdigest()[:64]

            seen_keys.add((uid, recurrence_id))

            normalized = _normalize_event(vevent, feed)

            # Skip events that have no parseable start time — they cannot be
            # stored (starts_at is non-nullable) and would crash the calendar UI.
            if normalized['starts_at'] is None:
                continue
            fingerprint = _payload_fingerprint(normalized)

            try:
                existing = CalendarEvent.objects.get(
                    feed=feed, ical_uid=uid, recurrence_id=recurrence_id
                )
                if _should_update(existing, vevent, normalized, fingerprint):
                    _apply_update(existing, normalized, fingerprint, batch)
                    existing.save()
                    updated += 1
                else:
                    existing.last_import_batch = batch
                    existing.is_missing_from_latest_import = False
                    existing.save(update_fields=['last_import_batch', 'is_missing_from_latest_import'])
                    unchanged += 1
            except CalendarEvent.DoesNotExist:
                _create_event(feed, batch, uid, recurrence_id, normalized, fingerprint)
                created += 1

        # Mark future events missing from this upload
        missing_qs = CalendarEvent.objects.filter(
            feed=feed,
            starts_at__gte=django_timezone.now(),
            is_cancelled=False,
        ).exclude(
            last_import_batch=batch,
        )
        missing_count = missing_qs.update(is_missing_from_latest_import=True)

        batch.events_created_count = created
        batch.events_updated_count = updated
        batch.events_unchanged_count = unchanged
        batch.events_missing_count = missing_count
        batch.status = 'success' if not batch.error_text else 'partial'
        batch.finished_at = django_timezone.now()
        batch.save()

    except Exception as exc:  # noqa: BLE001
        batch.status = 'failed'
        batch.error_text = str(exc)
        batch.finished_at = django_timezone.now()
        batch.save(update_fields=['status', 'error_text', 'finished_at'])
        raise


def _normalize_event(vevent: Any, feed: CalendarFeed) -> dict:
    """Extract and normalize all relevant fields from a VEVENT component."""

    def _to_aware_dt(val: Any) -> datetime | None:
        if val is None:
            return None
        if isinstance(val, datetime):
            if val.tzinfo is None:
                from zoneinfo import ZoneInfo
                tz_str = feed.timezone or 'UTC'
                return val.replace(tzinfo=ZoneInfo(tz_str))
            return val
        if isinstance(val, date):
            from zoneinfo import ZoneInfo
            tz_str = feed.timezone or 'UTC'
            return datetime(val.year, val.month, val.day, tzinfo=ZoneInfo(tz_str))
        return None

    dtstart_raw = vevent.get('DTSTART')
    dtend_raw = vevent.get('DTEND')
    dtstamp_raw = vevent.get('DTSTAMP')
    last_mod_raw = vevent.get('LAST-MODIFIED')

    dtstart = dtstart_raw.dt if dtstart_raw else None
    dtend = dtend_raw.dt if dtend_raw else None

    is_all_day = isinstance(dtstart, date) and not isinstance(dtstart, datetime)

    starts_at = _to_aware_dt(dtstart)
    ends_at = _to_aware_dt(dtend) or starts_at

    tz_str = ''
    if dtstart_raw and hasattr(dtstart_raw, 'params'):
        tz_str = str(dtstart_raw.params.get('TZID', ''))

    # Organizer
    organizer_raw = vevent.get('ORGANIZER', '')
    organizer_email = ''
    if organizer_raw:
        organizer_str = str(organizer_raw)
        organizer_email = organizer_str.replace('mailto:', '').replace('MAILTO:', '')

    # Attendees
    attendees_raw = vevent.get('ATTENDEE', [])
    if not isinstance(attendees_raw, list):
        attendees_raw = [attendees_raw]
    attendees = []
    for att in attendees_raw:
        att_str = str(att)
        params = att.params if hasattr(att, 'params') else {}
        attendees.append({
            'email': att_str.replace('mailto:', '').replace('MAILTO:', ''),
            'cn': str(params.get('CN', '')),
            'role': str(params.get('ROLE', '')),
            'status': str(params.get('PARTSTAT', '')),
        })

    # Meeting URL — prefer explicit URL field, fall back to scanning description
    # (Google Calendar embeds Meet links in DESCRIPTION, not URL)
    meeting_url = str(vevent.get('URL', ''))
    if not meeting_url:
        desc_raw = str(vevent.get('DESCRIPTION', ''))
        m = _MEETING_URL_RE.search(desc_raw)
        if m:
            meeting_url = m.group(0).rstrip('.')

    # RRULE presence indicates recurring base event
    is_recurring = bool(vevent.get('RRULE'))

    status_val = str(vevent.get('STATUS', 'CONFIRMED'))
    busy_status = str(vevent.get('TRANSP', 'OPAQUE'))

    recurrence_id_raw = vevent.get('RECURRENCE-ID')

    return {
        'title': str(vevent.get('SUMMARY', '(No title)')),
        'description': str(vevent.get('DESCRIPTION', '')),
        'location': str(vevent.get('LOCATION', '')),
        'starts_at': starts_at,
        'ends_at': ends_at,
        'starts_on_date': starts_at.date() if starts_at else None,
        'timezone': tz_str,
        'is_all_day': is_all_day,
        'is_recurring': is_recurring,
        'status': status_val,
        'busy_status': busy_status,
        'organizer_email': organizer_email,
        'attendee_count': len(attendees),
        'attendees_json': attendees,
        'meeting_url': meeting_url,
        'sequence': int(str(vevent.get('SEQUENCE', 0) or 0)),
        'dtstamp': _to_aware_dt(dtstamp_raw.dt if dtstamp_raw else None),
        'last_modified_at': _to_aware_dt(last_mod_raw.dt if last_mod_raw else None),
        'recurrence_id': str(recurrence_id_raw.dt) if recurrence_id_raw else '',
        'is_cancelled': status_val == 'CANCELLED',
        'provider_payload_json': _vevent_to_dict(vevent),
    }


def _vevent_to_dict(vevent: Any) -> dict:
    """Serialize a VEVENT to a plain dict for storage."""
    result = {}
    for key, value in vevent.items():
        try:
            result[key] = str(value)
        except Exception:  # noqa: BLE001
            result[key] = repr(value)
    return result


def _payload_fingerprint(normalized: dict) -> str:
    """SHA-256 of title + starts_at + ends_at + sequence for change detection."""
    src = json.dumps({
        'title': normalized['title'],
        'starts_at': str(normalized['starts_at']),
        'ends_at': str(normalized['ends_at']),
        'sequence': normalized['sequence'],
        'status': normalized['status'],
    }, sort_keys=True).encode()
    return hashlib.sha256(src).hexdigest()


def _should_update(
    existing: CalendarEvent,
    vevent: Any,
    normalized: dict,
    fingerprint: str,
) -> bool:
    incoming_seq = normalized['sequence']
    existing_seq = existing.sequence or 0

    if incoming_seq > existing_seq:
        return True
    if existing.source_fingerprint and existing.source_fingerprint != fingerprint:
        return True
    return False


def _apply_update(
    existing: CalendarEvent,
    normalized: dict,
    fingerprint: str,
    batch: CalendarImportBatch,
) -> None:
    """Update mutable fields on an existing event, preserving manual context."""
    for field in [
        'title', 'description', 'location', 'starts_at', 'ends_at', 'starts_on_date',
        'timezone', 'is_all_day', 'is_recurring', 'status', 'busy_status',
        'organizer_email', 'attendee_count', 'attendees_json', 'meeting_url',
        'sequence', 'dtstamp', 'last_modified_at', 'is_cancelled',
        'provider_payload_json',
    ]:
        setattr(existing, field, normalized[field])

    existing.normalized_payload_json = {k: str(v) for k, v in normalized.items() if k not in ('provider_payload_json', 'attendees_json')}
    existing.source_fingerprint = fingerprint
    existing.last_import_batch = batch
    existing.is_missing_from_latest_import = False

    # Preserve manual context overrides
    if existing.context_source != EventContextSource.MANUAL:
        if batch.feed.default_job_context_id:
            existing.job_context_id = batch.feed.default_job_context_id
            existing.context_source = EventContextSource.FEED_DEFAULT


def _create_event(
    feed: CalendarFeed,
    batch: CalendarImportBatch,
    ical_uid: str,
    recurrence_id: str,
    normalized: dict,
    fingerprint: str,
) -> CalendarEvent:
    norm_payload = {k: str(v) for k, v in normalized.items() if k not in ('provider_payload_json', 'attendees_json')}

    event = CalendarEvent(
        user=feed.user,
        feed=feed,
        last_import_batch=batch,
        ical_uid=ical_uid,
        recurrence_id=recurrence_id,
        source_fingerprint=fingerprint,
        normalized_payload_json=norm_payload,
        job_context=feed.default_job_context,
        context_source=(
            EventContextSource.FEED_DEFAULT if feed.default_job_context
            else EventContextSource.FEED_DEFAULT
        ),
    )
    for field in [
        'title', 'description', 'location', 'starts_at', 'ends_at', 'starts_on_date',
        'timezone', 'is_all_day', 'is_recurring', 'status', 'busy_status',
        'organizer_email', 'attendee_count', 'attendees_json', 'meeting_url',
        'sequence', 'dtstamp', 'last_modified_at', 'is_cancelled', 'provider_payload_json',
    ]:
        setattr(event, field, normalized[field])

    event.save()
    return event
