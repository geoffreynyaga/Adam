"""
core/notes.py -- Storage helpers for the notes filesystem.

All note file operations must go through this module.
Never use pathlib.Path or open() directly -- default_storage routes
correctly to S3 in production and the local filesystem in dev.
"""

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage


def notes_user_root(user) -> str:
    """Storage-relative root for a user's notes. e.g. notes/user@example.com"""
    return f'notes/{user.email}'


def context_prefix(user, context) -> str:
    """
    Storage-relative prefix for a job context folder.
    e.g. notes/user@example.com/Canonical
    Raises ValueError if notes_folder is not set on the context.
    """
    if not context.notes_folder:
        raise ValueError(
            f'JobContext "{context.slug}" has no notes_folder set. '
            'Set it in the admin before writing notes.'
        )
    return f'{notes_user_root(user)}/{context.notes_folder}'


def project_prefix(user, project) -> str:
    """
    Storage-relative prefix for a project folder.
    e.g. notes/user@example.com/<context>/my-project-slug
    """
    ctx = project.context
    if not ctx or not ctx.notes_folder:
        raise ValueError(
            f'Project "{project.pk}" has no context with notes_folder set.'
        )
    return f'{context_prefix(user, ctx)}/{project.slug}'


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
    if default_storage.exists(relative_path):
        if not overwrite:
            return relative_path
        default_storage.delete(relative_path)
    default_storage.save(relative_path, ContentFile(content.encode('utf-8')))
    return relative_path


def read_note(relative_path: str) -> str | None:
    """
    Read a note by storage-relative path.
    Returns None if the file does not exist.
    """
    if not default_storage.exists(relative_path):
        return None
    with default_storage.open(relative_path) as f:
        return f.read().decode('utf-8')
