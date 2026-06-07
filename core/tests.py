import os
from datetime import timedelta

import pytest
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.utils import timezone

from core.notes import read_note, write_note
from core.services.localhost_notes import cleanup_localhost_notes


def _save(path: str, content: str = "content") -> str:
    if default_storage.exists(path):
        default_storage.delete(path)
    return default_storage.save(path, ContentFile(content.encode("utf-8")))


def _touch_media_file(settings, path: str, modified_at) -> None:
    absolute_path = settings.MEDIA_ROOT / path
    timestamp = modified_at.timestamp()
    os.utime(absolute_path, (timestamp, timestamp))


@pytest.fixture
def note_storage(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    settings.LOCALHOST_NOTE_FLAGGING = True
    return tmp_path


def test_local_note_write_flags_markdown_path(note_storage):
    saved_path = write_note(
        "notes/geoff@example.com/Personal/Finances/2026-06-06-daily.md",
        "daily body",
        overwrite=True,
    )

    assert saved_path == "notes/geoff@example.com/Personal/Finances/2026-06-06-daily.localhost.md"
    assert default_storage.exists(saved_path)
    assert not default_storage.exists(
        "notes/geoff@example.com/Personal/Finances/2026-06-06-daily.md"
    )
    assert read_note("notes/geoff@example.com/Personal/Finances/2026-06-06-daily.md")


def test_local_overwrite_does_not_touch_unflagged_note(note_storage):
    requested_path = "notes/geoff@example.com/Personal/Finances/2026-06-06-daily.md"
    _save(requested_path, "production mirror")

    saved_path = write_note(requested_path, "localhost mirror", overwrite=True)

    assert saved_path == "notes/geoff@example.com/Personal/Finances/2026-06-06-daily.localhost.md"
    with default_storage.open(requested_path) as file_obj:
        assert file_obj.read().decode("utf-8") == "production mirror"
    assert read_note(requested_path) == "localhost mirror"


def test_production_note_write_leaves_filename_unchanged(settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    settings.LOCALHOST_NOTE_FLAGGING = False
    requested_path = "notes/geoff@example.com/Personal/Finances/2026-06-06-daily.md"

    saved_path = write_note(requested_path, "daily body", overwrite=True)

    assert saved_path == requested_path
    assert default_storage.exists(requested_path)
    assert not default_storage.exists(
        "notes/geoff@example.com/Personal/Finances/2026-06-06-daily.localhost.md"
    )


def test_cleanup_deletes_only_old_localhost_notes(note_storage, settings):
    now = timezone.now()
    old_localhost = _save("notes/geoff@example.com/Personal/old.localhost.md")
    new_localhost = _save("notes/geoff@example.com/Personal/new.localhost.md")
    normal_markdown = _save("notes/geoff@example.com/Personal/normal.md")
    non_note_localhost = _save("exports/report.localhost.md")
    skills_file = _save("skills/example.localhost.md")
    profiles_file = _save("profiles/profile.localhost.md")

    _touch_media_file(settings, old_localhost, now - timedelta(hours=25))
    _touch_media_file(settings, new_localhost, now)
    _touch_media_file(settings, normal_markdown, now - timedelta(hours=25))
    _touch_media_file(settings, non_note_localhost, now - timedelta(hours=25))
    _touch_media_file(settings, skills_file, now - timedelta(hours=25))
    _touch_media_file(settings, profiles_file, now - timedelta(hours=25))

    result = cleanup_localhost_notes(max_age_hours=24)

    assert result["deleted_files"] == 1
    assert not default_storage.exists(old_localhost)
    assert default_storage.exists(new_localhost)
    assert default_storage.exists(normal_markdown)
    assert default_storage.exists(non_note_localhost)
    assert default_storage.exists(skills_file)
    assert default_storage.exists(profiles_file)


def test_cleanup_prunes_empty_child_dirs_but_keeps_user_roots(note_storage, settings):
    old_localhost = _save("notes/geoff@example.com/Personal/Finances/old.localhost.md")
    _save("notes/other@example.com/Personal/keep.md")
    _touch_media_file(settings, old_localhost, timezone.now() - timedelta(hours=25))

    result = cleanup_localhost_notes(max_age_hours=24)

    assert result["deleted_files"] == 1
    assert result["removed_directories"] >= 2
    assert default_storage.exists("notes/geoff@example.com")
    assert not default_storage.exists("notes/geoff@example.com/Personal")
    assert default_storage.exists("notes/other@example.com/Personal/keep.md")
