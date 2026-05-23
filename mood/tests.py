from datetime import timedelta
from unittest.mock import patch

import pytest
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.storage import default_storage
from django.utils import timezone

from core.models import JobContext
from finance.models import (
    FinanceCycle,
    LocationClass,
    PaymentMethod,
    Transaction,
    TransactionDirection,
    TransactionSource,
)
from focus.models import FocusSession
from mood.models import Mood
from mood.tasks.enrich import (
    _format_mood_note_line,
    _mood_note_path,
    _mood_review_path,
    enrich_mood,
)

User = get_user_model()


def make_user(email="slice6@example.com", password="pass"):
    return User.objects.create_user(email=email, password=password)


def make_context(slug="job-a", name="Job A"):
    return JobContext.objects.create(
        slug=slug, name=name, color_hex="#111111", notes_folder="Job A"
    )


def make_transaction(user, context, occurred_at):
    cycle, _ = FinanceCycle.objects.get_or_create(
        user=user,
        cycle_start_date=occurred_at.date().replace(day=1),
        defaults={
            "cycle_end_date": occurred_at.date().replace(day=28),
        },
    )
    return Transaction.objects.create(
        cycle=cycle,
        context=context,
        amount_kes=100,
        counterparty="Acme Shop",
        direction=TransactionDirection.OUT,
        occurred_at=occurred_at,
        source=TransactionSource.MANUAL,
        payment_method=PaymentMethod.MPESA,
        location_class=LocationClass.UNKNOWN,
        raw_capture_text="coffee",
    )


@pytest.mark.django_db
def test_signal_enqueues_enrich_task_on_create():
    user = make_user("signal-create@example.com")

    with patch("mood.signals.enrich_mood.delay") as delay:
        mood = Mood.objects.create(
            user=user,
            captured_at=timezone.now(),
            score=3,
            role=Mood.Role.STANDALONE,
            source_kind=Mood.SourceKind.MANUAL_UI,
        )

    delay.assert_called_once_with(mood.pk)


@pytest.mark.django_db
def test_signal_skips_targeted_updates():
    user = make_user("signal-update@example.com")
    mood = Mood.objects.create(
        user=user,
        captured_at=timezone.now(),
        score=3,
        role=Mood.Role.STANDALONE,
        source_kind=Mood.SourceKind.MANUAL_UI,
    )

    with patch("mood.signals.enrich_mood.delay") as delay:
        mood.note = "edited"
        mood.save(update_fields=["note"])

    delay.assert_not_called()


@pytest.mark.django_db
def test_enrich_attaches_running_non_meeting_session_and_flips_role():
    user = make_user("attach@example.com")
    context = make_context("attach-job", "Attach Job")
    session = FocusSession.objects.create(
        user=user,
        context=context,
        kind=FocusSession.Kind.TASK,
        planned_minutes=30,
        started_at=timezone.now() - timedelta(minutes=10),
        status=FocusSession.Status.RUNNING,
        elapsed_seconds=0,
        source=FocusSession.Source.MANUAL,
    )
    mood = Mood.objects.create(
        user=user,
        captured_at=timezone.now(),
        score=2,
        energy=4,
        role=Mood.Role.STANDALONE,
        source_kind=Mood.SourceKind.MANUAL_UI,
    )

    result = enrich_mood(mood.pk)

    mood.refresh_from_db()
    assert result["attached_focus_session"] is True
    assert mood.focus_session_id == session.pk
    assert mood.role == Mood.Role.DURING


@pytest.mark.django_db
def test_enrich_leaves_explicit_source_fk_alone():
    user = make_user("explicit@example.com")
    context = make_context("explicit-job", "Explicit Job")
    running = FocusSession.objects.create(
        user=user,
        context=context,
        kind=FocusSession.Kind.TASK,
        planned_minutes=25,
        started_at=timezone.now() - timedelta(minutes=8),
        status=FocusSession.Status.RUNNING,
        elapsed_seconds=0,
        source=FocusSession.Source.MANUAL,
    )
    explicit = FocusSession.objects.create(
        user=user,
        context=context,
        kind=FocusSession.Kind.FREE,
        planned_minutes=15,
        started_at=timezone.now() - timedelta(minutes=3),
        status=FocusSession.Status.RUNNING,
        elapsed_seconds=0,
        source=FocusSession.Source.MANUAL,
    )
    mood = Mood.objects.create(
        user=user,
        captured_at=timezone.now(),
        score=4,
        role=Mood.Role.DURING,
        source_kind=Mood.SourceKind.FOCUS_SESSION_UI,
        focus_session=explicit,
    )

    result = enrich_mood(mood.pk)

    mood.refresh_from_db()
    assert result["attached_focus_session"] is False
    assert mood.focus_session_id == explicit.pk
    assert mood.focus_session_id != running.pk


@pytest.mark.django_db
def test_enrich_appends_daily_mood_note_line():
    user = make_user("note-line@example.com")
    captured_at = timezone.now().replace(hour=14, minute=5, second=0, microsecond=0)
    mood = Mood.objects.create(
        user=user,
        captured_at=captured_at,
        score=1,
        energy=5,
        labels=["anxious", "tired"],
        note="Deploy felt rough",
        role=Mood.Role.POST,
        source_kind=Mood.SourceKind.MANUAL_UI,
    )
    path = _mood_note_path(mood)
    if default_storage.exists(path):
        default_storage.delete(path)

    try:
        enrich_mood(mood.pk)
        with default_storage.open(path) as handle:
            content = handle.read().decode("utf-8")
        assert _format_mood_note_line(mood) in content
    finally:
        if default_storage.exists(path):
            default_storage.delete(path)


@pytest.mark.django_db
def test_enrich_appends_note_only_once_per_mood():
    user = make_user("note-once@example.com")
    mood = Mood.objects.create(
        user=user,
        captured_at=timezone.now(),
        score=3,
        role=Mood.Role.STANDALONE,
        source_kind=Mood.SourceKind.MANUAL_UI,
    )
    path = _mood_note_path(mood)
    if default_storage.exists(path):
        default_storage.delete(path)

    try:
        first = enrich_mood(mood.pk)
        second = enrich_mood(mood.pk)
        with default_storage.open(path) as handle:
            content = handle.read().decode("utf-8")
        assert first["note_written"] is True
        assert second["note_written"] is False
        assert content.count(f"<!-- mood:{mood.pk} -->") == 1
    finally:
        if default_storage.exists(path):
            default_storage.delete(path)


@pytest.mark.django_db
def test_enrich_flags_recent_transaction_candidate_for_review():
    user = make_user("review@example.com")
    context = make_context("review-job", "Review Job")
    captured_at = timezone.now().replace(second=0, microsecond=0)
    tx = make_transaction(user, context, captured_at - timedelta(minutes=3))
    mood = Mood.objects.create(
        user=user,
        captured_at=captured_at,
        score=2,
        role=Mood.Role.STANDALONE,
        source_kind=Mood.SourceKind.MANUAL_UI,
    )
    review_path = _mood_review_path(mood)
    if default_storage.exists(review_path):
        default_storage.delete(review_path)

    try:
        result = enrich_mood(mood.pk)
        with default_storage.open(review_path) as handle:
            content = handle.read().decode("utf-8")
        assert result["transaction_review"] == {"candidate_ids": [tx.pk], "ambiguous": False}
        assert f"tx={tx.pk}" in content
        assert f"<!-- mood-review:{mood.pk} -->" in content
    finally:
        if default_storage.exists(review_path):
            default_storage.delete(review_path)


@pytest.mark.django_db
def test_enrich_logs_soft_notification_threshold_hit():
    user = make_user("threshold@example.com")
    now = timezone.now().replace(second=0, microsecond=0)
    cache.clear()
    Mood.objects.create(
        user=user,
        captured_at=now - timedelta(minutes=50),
        score=2,
        role=Mood.Role.STANDALONE,
        source_kind=Mood.SourceKind.MANUAL_UI,
    )
    Mood.objects.create(
        user=user,
        captured_at=now - timedelta(minutes=25),
        score=1,
        role=Mood.Role.STANDALONE,
        source_kind=Mood.SourceKind.MANUAL_UI,
    )
    mood = Mood.objects.create(
        user=user,
        captured_at=now,
        score=0,
        role=Mood.Role.STANDALONE,
        source_kind=Mood.SourceKind.MANUAL_UI,
    )

    result = enrich_mood(mood.pk)
    second = enrich_mood(mood.pk)

    assert result["soft_notification_triggered"] is True
    assert second["soft_notification_triggered"] is False
    assert (
        cache.get(f"soft-notification:{user.pk}:low-mood-hour:{now:%Y%m%d%H}")
        == "Things have been heavy this hour. Want to step away for 10?"
    )
