"""
core/notes.py -- Storage helpers for the notes filesystem.

All note file operations must go through this module.
Never use pathlib.Path or open() directly -- default_storage routes
correctly to S3 in production and the local filesystem in dev.
"""

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.utils.text import slugify


def notes_user_root(user) -> str:
    """Storage-relative root for a user's notes. e.g. notes/user@example.com"""
    return f"notes/{user.email}"


def context_prefix(user, context) -> str:
    """
    Storage-relative prefix for a job context folder.
    e.g. notes/user@example.com/Canonical
    Raises ValueError if notes_folder is not set on the context.
    """
    if not context.notes_folder:
        raise ValueError(
            f'JobContext "{context.slug}" has no notes_folder set. '
            "Set it in the admin before writing notes."
        )
    return f"{notes_user_root(user)}/{context.notes_folder}"


def project_prefix(user, project) -> str:
    """
    Storage-relative prefix for a project folder.
    e.g. notes/user@example.com/<context>/projects/my-project-slug
    """
    ctx = project.context
    if not ctx or not ctx.notes_folder:
        raise ValueError(f'Project "{project.pk}" has no context with notes_folder set.')
    return f"{context_prefix(user, ctx)}/projects/{project.slug}"


def project_md_path(user, project) -> str:
    """
    Storage-relative path to the project's main markdown file.
    e.g. notes/user@example.com/<context>/projects/my-project-slug/my-project-slug.md
    """
    return f"{project_prefix(user, project)}/{project.slug}.md"


def contact_prefix(user, contact) -> str:
    ctx = contact.context
    if not ctx or not ctx.notes_folder:
        raise ValueError(f'Contact "{contact.pk}" has no context with notes_folder set.')
    if not contact.handle:
        raise ValueError(f'Contact "{contact.pk}" has no handle/slug for note storage.')
    return f"{context_prefix(user, ctx)}/People/{contact.handle}"


def one_on_one_path(user, contact) -> str:
    return f"{contact_prefix(user, contact)}/meetings.md"


def loose_meeting_path(user, context, date_value, title: str) -> str:
    iso_date = date_value.isoformat()
    title_slug = slugify(title) or "meeting"
    return f"{context_prefix(user, context)}/meetings/{iso_date}--{title_slug}.md"


def recurring_meeting_path(user, context, title: str) -> str:
    """
    Storage-relative path for a recurring meeting's persistent notes file.
    e.g. notes/user@example.com/Canonical/meetings/weekly-multipass-sync.md

    No date in the filename -- all occurrences prepend into the same file.
    """
    title_slug = slugify(title) or "meeting"
    return f"{context_prefix(user, context)}/meetings/{title_slug}.md"


def localhost_note_path(relative_path: str) -> str:
    """
    Return the local/dev-safe storage path for a note write/read.

    Localhost note mirrors are intentionally flagged so they cannot be mistaken
    for production vault files if they escape into shared storage.
    """
    if not getattr(settings, "LOCALHOST_NOTE_FLAGGING", False):
        return relative_path
    if not relative_path.startswith("notes/"):
        return relative_path
    if not relative_path.endswith(".md"):
        return relative_path
    if relative_path.endswith(".localhost.md"):
        return relative_path

    stem = relative_path[:-3]
    return f"{stem}.localhost.md"


def write_note(relative_path: str, content: str, overwrite: bool = False) -> str:
    """
    Write markdown content to storage.

    relative_path is relative to MEDIA_ROOT, e.g.:
        notes/user@example.com/Canonical/my-project/index.md

    In production this writes to S3. In dev it writes to the local filesystem.

    S3Boto3Storage is configured with file_overwrite=False, which means saving
    an existing path appends a suffix instead of replacing the file.
    We handle this explicitly: delete first if overwrite=True, skip if False.

    Returns the path as saved.
    """
    relative_path = localhost_note_path(relative_path)
    if default_storage.exists(relative_path):
        if not overwrite:
            return relative_path
        default_storage.delete(relative_path)
    default_storage.save(relative_path, ContentFile(content.encode("utf-8")))
    return relative_path


def read_note(relative_path: str) -> str | None:
    """
    Read a note by storage-relative path.
    Returns None if the file does not exist.
    """
    relative_path = localhost_note_path(relative_path)
    if not default_storage.exists(relative_path):
        return None
    with default_storage.open(relative_path) as f:
        return f.read().decode("utf-8")


def rename_note(source_path: str, destination_path: str) -> str:
    """
    Move a note through Django storage so the operation works for both local
    files and S3-backed production storage.
    """
    source_storage_path = localhost_note_path(source_path)
    destination_storage_path = localhost_note_path(destination_path)

    if source_storage_path == destination_storage_path:
        return destination_path
    if not default_storage.exists(source_storage_path):
        raise FileNotFoundError(source_path)
    if default_storage.exists(destination_storage_path):
        raise FileExistsError(destination_path)

    with default_storage.open(source_storage_path) as source_file:
        default_storage.save(destination_storage_path, source_file)
    default_storage.delete(source_storage_path)
    return destination_path


def append_note(relative_path: str, block: str) -> str:
    existing = read_note(relative_path) or ""
    joiner = "" if not existing or existing.endswith("\n") else "\n"
    return write_note(relative_path, f"{existing}{joiner}{block}", overwrite=True)


def prepend_note(relative_path: str, block: str) -> str:
    """
    Insert block before the first ## meeting entry in the file so the newest
    note appears at the top. Preserves frontmatter and any header lines above
    the first ## section.

    If no ## entry exists yet (first save), the block is appended after the
    existing header content.
    """
    existing = read_note(relative_path) or ""
    import re

    # Find the position of the first ## date entry (## YYYY-MM-DD ...)
    match = re.search(r"\n(## \d{4}-\d{2}-\d{2})", existing)
    if match:
        split_at = match.start() + 1  # keep the \n before ## in the header section
        header = existing[:split_at]
        rest = existing[split_at:]
        return write_note(relative_path, f"{header}{block.strip()}\n\n{rest}", overwrite=True)
    # No existing meeting entries -- first save
    joiner = (
        "\n\n"
        if existing and not existing.endswith("\n\n")
        else ("\n" if existing and not existing.endswith("\n") else "")
    )
    return write_note(relative_path, f"{existing}{joiner}{block.strip()}\n", overwrite=True)


def load_skill(name: str) -> str:
    """
    Load a skill file by name (without the .md extension).

    Search order:
    1. media/skills/<name>.md via default_storage -- editable at runtime, works
       on both local filesystem (dev) and S3 (production).
    2. claude/agents/skills/<name>.md via Path -- checked-in fallback, local
       filesystem only, safe because this path is deployed with the codebase.

    Returns the file contents, or an empty string if neither path exists.
    All Anthropic calls that use a skill file must go through this function
    so skill loading is consistent and the search order is enforced in one place.
    """
    from pathlib import Path

    from django.conf import settings

    # 1. media/skills/ -- runtime-editable, routes through storage backend
    storage_path = f"skills/{name}.md"
    if default_storage.exists(storage_path):
        with default_storage.open(storage_path) as f:
            return f.read().decode("utf-8")

    # 2. claude/agents/skills/ -- checked-in fallback, local filesystem
    fallback = Path(settings.BASE_DIR) / "claude" / "agents" / "skills" / f"{name}.md"
    if fallback.exists():
        return fallback.read_text(encoding="utf-8")

    return ""
