from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

import calendar_app.api.views as calendar_views
import calendar_app.tasks as calendar_tasks
from calendar_app.models import CalendarSettings, Meeting, StagedCalendarEvent
from core.models import JobContext
from focus.models import FocusSession
from focus.tasks import complete_meeting_sessions
from people.models import Contact, Interaction, InteractionType

User = get_user_model()


def make_user(email="test@example.com", password="pass"):
    return User.objects.create_user(email=email, password=password)


def make_meeting(user, starts_delta_minutes=-60, duration_minutes=30, title="Sprint sync"):
    now = timezone.now()
    starts_at = now + timedelta(minutes=starts_delta_minutes)
    ends_at = starts_at + timedelta(minutes=duration_minutes)
    return Meeting.objects.create(
        user=user,
        device_event_id=f"evt-{title[:8]}-{starts_at.isoformat()}",
        title=title,
        starts_at=starts_at,
        ends_at=ends_at,
        starts_on_date=starts_at.date(),
    )


def make_client(user):
    client = APIClient()
    client.force_authenticate(user=user)
    return client


def make_staged_event(user, title="Sprint sync", starts_delta_minutes=60, calendar_id="work"):
    starts_at = timezone.now() + timedelta(minutes=starts_delta_minutes)
    return StagedCalendarEvent.objects.create(
        user=user,
        device_event_id=f"staged-{title[:8]}-{starts_at.isoformat()}",
        device_calendar_id=calendar_id,
        device_calendar_title="Work",
        title=title,
        starts_at=starts_at,
        ends_at=starts_at + timedelta(minutes=30),
        starts_on_date=starts_at.date(),
    )


def _stub_meeting_note_side_effects(monkeypatch):
    writes: list[tuple[str, str]] = []

    monkeypatch.setattr(
        calendar_views,
        "prepend_note",
        lambda path, content: writes.append((path, content)),
    )
    monkeypatch.setattr(
        calendar_tasks.extract_meeting_suggestions, "delay", lambda *args, **kwargs: None
    )
    monkeypatch.setattr(calendar_tasks.format_meeting_notes, "delay", lambda *args, **kwargs: None)
    return writes


# ─── MeetingAcceptView ────────────────────────────────────────────────────────


@pytest.mark.django_db
def test_accept_past_meeting_creates_completed_session():
    user = make_user()
    client = make_client(user)
    meeting = make_meeting(user, starts_delta_minutes=-90, duration_minutes=30)

    resp = client.post(f"/api/calendar/meetings/{meeting.pk}/accept/")

    assert resp.status_code == 200
    assert "focus_session_id" in resp.data
    assert resp.data["meeting_ended"] is True

    session = FocusSession.objects.get(meeting=meeting)
    assert session.status == FocusSession.Status.COMPLETED
    assert session.kind == FocusSession.Kind.MEETING
    assert session.elapsed_seconds == 30 * 60
    assert session.planned_minutes == 30
    assert session.source == FocusSession.Source.MEETING_ACCEPT


@pytest.mark.django_db
def test_accept_future_meeting_creates_running_session():
    user = make_user()
    client = make_client(user)
    meeting = make_meeting(user, starts_delta_minutes=60, duration_minutes=60)

    resp = client.post(f"/api/calendar/meetings/{meeting.pk}/accept/")

    assert resp.status_code == 200
    assert resp.data["meeting_ended"] is False

    session = FocusSession.objects.get(meeting=meeting)
    assert session.status == FocusSession.Status.RUNNING
    assert session.elapsed_seconds == 0


@pytest.mark.django_db
def test_dedupe_re_accept_does_not_create_second_session():
    user = make_user()
    client = make_client(user)
    meeting = make_meeting(user, starts_delta_minutes=-30, duration_minutes=30)

    client.post(f"/api/calendar/meetings/{meeting.pk}/accept/")
    client.post(f"/api/calendar/meetings/{meeting.pk}/accept/")

    assert FocusSession.objects.filter(meeting=meeting).count() == 1


@pytest.mark.django_db
def test_re_accept_updates_planned_minutes_after_meeting_edit():
    user = make_user()
    client = make_client(user)
    meeting = make_meeting(user, starts_delta_minutes=-90, duration_minutes=30)

    client.post(f"/api/calendar/meetings/{meeting.pk}/accept/")

    meeting.ends_at = meeting.starts_at + timedelta(minutes=45)
    meeting.save()

    client.post(f"/api/calendar/meetings/{meeting.pk}/accept/")

    session = FocusSession.objects.get(meeting=meeting)
    assert session.planned_minutes == 45
    assert session.elapsed_seconds == 45 * 60


@pytest.mark.django_db
def test_accept_matching_attendee_logs_single_relationship_interaction():
    user = make_user()
    client = make_client(user)
    context = JobContext.objects.create(name="Job A", created_by=user)
    contact = Contact.objects.create(
        full_name="Ada Lovelace",
        email="ada@example.com",
        context=context,
        created_by=user,
    )
    meeting = make_meeting(user, starts_delta_minutes=-90, duration_minutes=30)
    meeting.job_context = context
    meeting.attendees_json = [{"name": "Ada Lovelace", "email": "ada@example.com"}]
    meeting.save()

    first = client.post(f"/api/calendar/meetings/{meeting.pk}/accept/")
    second = client.post(f"/api/calendar/meetings/{meeting.pk}/accept/")

    assert first.status_code == 200
    assert second.status_code == 200
    assert (
        Interaction.objects.filter(
            contact=contact,
            interaction_type=InteractionType.MEETING,
            occurred_at=meeting.starts_at,
        ).count()
        == 1
    )
    contact.refresh_from_db()
    assert contact.relationship_strength == 3


@pytest.mark.django_db
def test_re_accept_does_not_overwrite_cancelled_session():
    user = make_user()
    client = make_client(user)
    meeting = make_meeting(user, starts_delta_minutes=-90, duration_minutes=30)

    client.post(f"/api/calendar/meetings/{meeting.pk}/accept/")
    FocusSession.objects.filter(meeting=meeting).update(status=FocusSession.Status.CANCELLED)

    client.post(f"/api/calendar/meetings/{meeting.pk}/accept/")

    session = FocusSession.objects.get(meeting=meeting)
    assert session.status == FocusSession.Status.CANCELLED


@pytest.mark.django_db
def test_accept_other_users_meeting_returns_404():
    user = make_user()
    other = make_user("other@example.com")
    client = make_client(user)
    meeting = make_meeting(other)

    resp = client.post(f"/api/calendar/meetings/{meeting.pk}/accept/")

    assert resp.status_code == 404


@pytest.mark.django_db
def test_add_notes_uses_default_calendar_context_when_meeting_has_none(monkeypatch):
    user = make_user()
    client = make_client(user)
    meeting = make_meeting(user, starts_delta_minutes=-90, duration_minutes=30)
    context = JobContext.objects.create(name="Job A", created_by=user)
    CalendarSettings.objects.create(user=user, default_job_context=context)
    writes = _stub_meeting_note_side_effects(monkeypatch)

    resp = client.post(
        f"/api/calendar/meetings/{meeting.pk}/notes/",
        {"notes_markdown": "Weekly summary"},
        format="json",
    )

    assert resp.status_code == 200
    meeting.refresh_from_db()
    assert meeting.job_context == context
    assert meeting.notes_file_path
    assert writes
    assert writes[0][0] == meeting.notes_file_path


@pytest.mark.django_db
def test_add_notes_accepts_manual_notes_file_path_override(monkeypatch):
    user = make_user()
    client = make_client(user)
    meeting = make_meeting(user, starts_delta_minutes=-90, duration_minutes=30)
    meeting.organizer_email = "lead@example.com"
    meeting.attendees_json = [{"name": "Ada Lovelace", "email": "ada@example.com"}]
    meeting.save(update_fields=["organizer_email", "attendees_json", "updated_at"])
    writes = _stub_meeting_note_side_effects(monkeypatch)

    resp = client.post(
        f"/api/calendar/meetings/{meeting.pk}/notes/",
        {
            "notes_markdown": "Weekly summary",
            "notes_file_path": "job-a/meetings.md",
        },
        format="json",
    )

    assert resp.status_code == 200
    meeting.refresh_from_db()
    assert meeting.notes_file_path == "job-a/meetings.md"
    assert writes == [("job-a/meetings.md", writes[0][1])]
    assert (
        "**Attendees:** lead@example.com (organizer), Ada Lovelace <ada@example.com>"
        in writes[0][1]
    )


@pytest.mark.django_db
def test_add_notes_still_succeeds_when_agent_enqueue_fails(monkeypatch):
    user = make_user()
    client = make_client(user)
    meeting = make_meeting(user, starts_delta_minutes=-90, duration_minutes=30)
    context = JobContext.objects.create(name="Job A", created_by=user)
    CalendarSettings.objects.create(user=user, default_job_context=context)
    writes = []

    monkeypatch.setattr(
        calendar_views,
        "prepend_note",
        lambda path, content: writes.append((path, content)),
    )

    def fail_enqueue(*args, **kwargs):
        raise RuntimeError("broker down")

    monkeypatch.setattr(calendar_tasks.extract_meeting_suggestions, "delay", fail_enqueue)

    resp = client.post(
        f"/api/calendar/meetings/{meeting.pk}/notes/",
        {"notes_markdown": "Weekly summary"},
        format="json",
    )

    assert resp.status_code == 200
    meeting.refresh_from_db()
    assert meeting.notes_saved_at is not None
    assert writes


@pytest.mark.django_db
def test_ranged_meeting_list_is_not_truncated_to_twenty():
    user = make_user()
    client = make_client(user)
    now = timezone.now()
    for index in range(25):
        make_meeting(
            user,
            starts_delta_minutes=index * 10,
            title=f"Meeting {index}",
        )

    resp = client.get(
        "/api/calendar/meetings/",
        {
            "start": (now - timedelta(hours=1)).isoformat(),
            "end": (now + timedelta(hours=6)).isoformat(),
        },
    )

    assert resp.status_code == 200
    assert len(resp.data) == 25


@pytest.mark.django_db
def test_accept_matching_title_inherits_context_and_file_without_marking_done():
    user = make_user()
    client = make_client(user)
    context = JobContext.objects.create(name="Job A", created_by=user)
    previous = make_meeting(user, starts_delta_minutes=-1440, title="Weekly sync")
    previous.job_context = context
    previous.is_recurring = True
    previous.notes_file_path = "notes/test@example.com/Job A/meetings/weekly-sync.md"
    previous.notes_saved_at = timezone.now()
    previous.is_done = True
    previous.save()
    staged = make_staged_event(user, title="Weekly sync")

    resp = client.post(f"/api/calendar/staged-events/{staged.pk}/accept/", {}, format="json")

    assert resp.status_code == 200
    created = Meeting.objects.get(source_event=staged)
    assert created.job_context == context
    assert created.is_recurring is True
    assert created.notes_file_path == previous.notes_file_path
    assert created.notes_saved_at is None
    assert created.is_done is False


@pytest.mark.django_db
def test_meeting_done_state_is_explicit_and_independent_of_notes():
    user = make_user()
    client = make_client(user)
    meeting = make_meeting(user)
    meeting.notes_file_path = "notes/test@example.com/meetings/sprint-sync.md"
    meeting.notes_saved_at = timezone.now()
    meeting.save()

    detail = client.get(f"/api/calendar/meetings/{meeting.pk}/")
    assert detail.data["is_done"] is False

    resp = client.patch(
        f"/api/calendar/meetings/{meeting.pk}/settings/",
        {"is_done": True},
        format="json",
    )

    assert resp.status_code == 200
    assert resp.data["is_done"] is True


@pytest.mark.django_db
def test_calendar_settings_expose_and_filter_synced_calendars():
    user = make_user()
    client = make_client(user)
    make_staged_event(user, title="Work event", calendar_id="work")
    personal = make_staged_event(user, title="Personal event", calendar_id="personal")
    personal.device_calendar_title = "Personal"
    personal.save(update_fields=["device_calendar_title", "updated_at"])

    settings_resp = client.patch(
        "/api/calendar/settings/",
        {"default_device_calendar_id": "work"},
        format="json",
    )
    assert settings_resp.status_code == 200
    assert settings_resp.data["default_device_calendar_id"] == "work"
    assert {item["id"] for item in settings_resp.data["available_calendars"]} == {
        "personal",
        "work",
    }

    events_resp = client.get("/api/calendar/staged-events/", {"device_calendar_id": "work"})
    assert events_resp.status_code == 200
    assert [event["title"] for event in events_resp.data] == ["Work event"]


@pytest.mark.django_db
def test_rename_notes_updates_every_linked_meeting(monkeypatch):
    user = make_user()
    client = make_client(user)
    source_path = "notes/test@example.com/Work/meetings/ugly-name.md"
    first = make_meeting(user, title="Weekly sync")
    second = make_meeting(user, starts_delta_minutes=60, title="Weekly sync")
    Meeting.objects.filter(pk__in=[first.pk, second.pk]).update(notes_file_path=source_path)
    moves = []
    monkeypatch.setattr(
        calendar_views,
        "rename_note",
        lambda source, destination: moves.append((source, destination)),
    )

    resp = client.post(
        f"/api/calendar/meetings/{first.pk}/rename-notes/",
        {"filename": "weekly-team-sync"},
        format="json",
    )

    destination = "notes/test@example.com/Work/meetings/weekly-team-sync.md"
    assert resp.status_code == 200
    assert moves == [(source_path, destination)]
    assert (
        Meeting.objects.filter(
            pk__in=[first.pk, second.pk],
            notes_file_path=destination,
        ).count()
        == 2
    )


# ─── MeetingUnattendedView ────────────────────────────────────────────────────


@pytest.mark.django_db
def test_unattended_flips_session_to_cancelled():
    user = make_user()
    client = make_client(user)
    meeting = make_meeting(user, starts_delta_minutes=-90, duration_minutes=30)

    client.post(f"/api/calendar/meetings/{meeting.pk}/accept/")
    resp = client.patch(f"/api/calendar/meetings/{meeting.pk}/unattended/")

    assert resp.status_code == 200
    session = FocusSession.objects.get(meeting=meeting)
    assert session.status == FocusSession.Status.CANCELLED
    assert session.elapsed_seconds == 0


@pytest.mark.django_db
def test_unattended_without_session_returns_404():
    user = make_user()
    client = make_client(user)
    meeting = make_meeting(user)

    resp = client.patch(f"/api/calendar/meetings/{meeting.pk}/unattended/")

    assert resp.status_code == 404


@pytest.mark.django_db
def test_unattended_is_idempotent():
    user = make_user()
    client = make_client(user)
    meeting = make_meeting(user, starts_delta_minutes=-90, duration_minutes=30)

    client.post(f"/api/calendar/meetings/{meeting.pk}/accept/")
    client.patch(f"/api/calendar/meetings/{meeting.pk}/unattended/")
    resp = client.patch(f"/api/calendar/meetings/{meeting.pk}/unattended/")

    assert resp.status_code == 200
    session = FocusSession.objects.get(meeting=meeting)
    assert session.status == FocusSession.Status.CANCELLED


# ─── complete_meeting_sessions beat task ──────────────────────────────────────


def _make_running_meeting_session(user, starts_delta_minutes=-90, duration_minutes=30):
    meeting = make_meeting(
        user, starts_delta_minutes=starts_delta_minutes, duration_minutes=duration_minutes
    )
    session = FocusSession.objects.create(
        user=user,
        meeting=meeting,
        kind=FocusSession.Kind.MEETING,
        planned_minutes=duration_minutes,
        started_at=meeting.starts_at,
        status=FocusSession.Status.RUNNING,
        elapsed_seconds=0,
        source=FocusSession.Source.MEETING_ACCEPT,
    )
    return session, meeting


@pytest.mark.django_db
def test_beat_task_completes_running_past_sessions():
    user = make_user()
    session, meeting = _make_running_meeting_session(
        user, starts_delta_minutes=-90, duration_minutes=30
    )

    result = complete_meeting_sessions()

    assert result["completed"] == 1
    session.refresh_from_db()
    assert session.status == FocusSession.Status.COMPLETED
    assert session.elapsed_seconds == 30 * 60
    assert session.ended_at == meeting.ends_at


@pytest.mark.django_db
def test_beat_task_does_not_touch_future_sessions():
    user = make_user()
    session, _ = _make_running_meeting_session(user, starts_delta_minutes=30, duration_minutes=30)

    result = complete_meeting_sessions()

    assert result["completed"] == 0
    session.refresh_from_db()
    assert session.status == FocusSession.Status.RUNNING


@pytest.mark.django_db
def test_beat_task_skips_already_completed_sessions():
    user = make_user()
    session, _ = _make_running_meeting_session(user, starts_delta_minutes=-90, duration_minutes=30)
    session.status = FocusSession.Status.COMPLETED
    session.save()

    result = complete_meeting_sessions()

    assert result["completed"] == 0


@pytest.mark.django_db
def test_beat_task_skips_cancelled_sessions():
    user = make_user()
    session, _ = _make_running_meeting_session(user, starts_delta_minutes=-90, duration_minutes=30)
    session.status = FocusSession.Status.CANCELLED
    session.save()

    result = complete_meeting_sessions()

    assert result["completed"] == 0


@pytest.mark.django_db
def test_beat_task_elapsed_seconds_matches_meeting_duration():
    user = make_user()
    session, _ = _make_running_meeting_session(user, starts_delta_minutes=-120, duration_minutes=45)

    complete_meeting_sessions()

    session.refresh_from_db()
    assert session.elapsed_seconds == 45 * 60
