from datetime import timedelta

from django.core.files.storage import default_storage
from django.utils import timezone

LOCALHOST_NOTE_SUFFIX = ".localhost.md"
NOTES_ROOT = "notes"


def _walk_storage(prefix: str):
    try:
        directories, files = default_storage.listdir(prefix)
    except (FileNotFoundError, OSError):
        return

    for filename in sorted(files):
        yield f"{prefix}/{filename}", False

    for dirname in sorted(directories):
        if dirname.startswith("."):
            continue
        child_prefix = f"{prefix}/{dirname}"
        yield from _walk_storage(child_prefix)
        yield child_prefix, True


def _is_user_root(path: str) -> bool:
    return path.count("/") == 1 and path.startswith(f"{NOTES_ROOT}/")


def _is_empty_directory(path: str) -> bool:
    try:
        directories, files = default_storage.listdir(path)
    except (FileNotFoundError, OSError, NotADirectoryError):
        return False
    return not directories and not files


def _is_old_enough(path: str, cutoff) -> bool:
    try:
        modified_at = default_storage.get_modified_time(path)
    except (FileNotFoundError, OSError, NotImplementedError):
        return False
    if timezone.is_naive(modified_at):
        modified_at = timezone.make_aware(modified_at, timezone.get_current_timezone())
    return modified_at <= cutoff


def cleanup_localhost_notes(max_age_hours: float = 24) -> dict:
    """
    Delete expired local/dev note mirrors from the notes tree.

    Only files whose basename ends with ".localhost.md" are eligible. Empty
    directories below notes/<user>/ are removed after file cleanup.
    """
    cutoff = timezone.now() - timedelta(hours=max_age_hours)
    deleted_files = 0
    removed_directories = 0

    entries = list(_walk_storage(NOTES_ROOT))
    for path, is_directory in entries:
        if is_directory:
            continue
        basename = path.rsplit("/", 1)[-1]
        if not basename.endswith(LOCALHOST_NOTE_SUFFIX):
            continue
        if not _is_old_enough(path, cutoff):
            continue
        default_storage.delete(path)
        deleted_files += 1

    for path, is_directory in entries:
        if not is_directory:
            continue
        if path == NOTES_ROOT or _is_user_root(path):
            continue
        if _is_empty_directory(path):
            default_storage.delete(path)
            removed_directories += 1

    return {
        "deleted_files": deleted_files,
        "removed_directories": removed_directories,
        "max_age_hours": max_age_hours,
    }
