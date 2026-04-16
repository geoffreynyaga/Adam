"""
intelligence/context_loader.py -- Loads relevant notes from storage into LLM system prompts.

All functions return strings ready to concatenate into a system prompt.
They are called by the capture pipeline and the daily briefing task.

Slicing strategy
----------------
Each file is sliced to FILE_SLICE_CHARS before concatenation so every file
gets some representation rather than a few large files consuming the whole budget.
Files are sorted most-recent-first by filename (date-named files like YYYY-MM-DD.md
sort correctly; other files fall back to lexicographic descending).
Concatenation stops once the per-section cap is reached.
"""

import logging
from pathlib import Path, PurePosixPath

from django.conf import settings
from django.core.files.storage import default_storage

logger = logging.getLogger(__name__)

FILE_SLICE_CHARS = 1500
MAX_PROJECT_CONTEXT_CHARS = 6000
MAX_CONTEXT_FILES_CHARS = 4000
MAX_TOTAL_INJECTED_CHARS = 12000


def _slice(content: str, max_chars: int = FILE_SLICE_CHARS) -> str:
    if len(content) <= max_chars:
        return content
    return content[:max_chars] + '\n... [truncated]'


def _list_md_files(storage_prefix: str) -> list[str]:
    """
    Return storage-relative paths of all .md files directly inside storage_prefix.
    Sorted descending by filename so date-named files (YYYY-MM-DD.md) come newest-first.
    Silently returns [] if the prefix does not exist.
    """
    try:
        _, files = default_storage.listdir(storage_prefix)
    except (FileNotFoundError, NotADirectoryError, OSError):
        return []
    md_files = sorted(
        [f for f in files if f.endswith('.md')],
        reverse=True,
    )
    return [f'{storage_prefix}/{f}' for f in md_files]


def load_project_context(user, project) -> str:
    """
    Load up to MAX_PROJECT_CONTEXT_CHARS of notes from a project's note folder.

    Reads index.md first (most important), then all other .md files in the folder
    newest-first until the budget is exhausted.

    Returns a labelled block ready to append to a system prompt.
    Returns empty string if the project has no notes folder or no files.
    """
    from core.notes import project_prefix

    try:
        prefix = project_prefix(user, project)
    except ValueError as exc:
        logger.debug('context_loader.load_project_context: %s', exc)
        return ''

    parts = []
    budget = MAX_PROJECT_CONTEXT_CHARS

    # Always load index.md first
    index_path = f'{prefix}/index.md'
    if default_storage.exists(index_path):
        try:
            with default_storage.open(index_path) as f:
                raw = f.read().decode('utf-8')
            chunk = _slice(raw)
            parts.append(f'### {index_path}\n{chunk}')
            budget -= len(chunk)
        except Exception as exc:
            logger.warning('context_loader: failed to read %s: %s', index_path, exc)

    # Then remaining .md files in the folder, newest-first
    all_files = _list_md_files(prefix)
    for fpath in all_files:
        if budget <= 0:
            break
        if PurePosixPath(fpath).name == 'index.md':
            continue
        try:
            with default_storage.open(fpath) as f:
                raw = f.read().decode('utf-8')
            chunk = _slice(raw, min(FILE_SLICE_CHARS, budget))
            parts.append(f'### {fpath}\n{chunk}')
            budget -= len(chunk)
        except Exception as exc:
            logger.warning('context_loader: failed to read %s: %s', fpath, exc)

    if not parts:
        return ''

    return f'## Project context: {project.title}\n\n' + '\n\n'.join(parts)


def load_context_files(user, context, subfolder: str = '') -> str:
    """
    Load up to MAX_CONTEXT_FILES_CHARS of .md files from a job context folder.

    If subfolder is given, scans <context_prefix>/<subfolder>/.
    Otherwise scans the context root directly (one level only).

    Returns a labelled block. Returns empty string if nothing found.
    """
    from core.notes import context_prefix

    try:
        prefix = context_prefix(user, context)
    except ValueError as exc:
        logger.debug('context_loader.load_context_files: %s', exc)
        return ''

    target = f'{prefix}/{subfolder}' if subfolder else prefix

    all_files = _list_md_files(target)
    if not all_files:
        return ''

    parts = []
    budget = MAX_CONTEXT_FILES_CHARS

    for fpath in all_files:
        if budget <= 0:
            break
        try:
            with default_storage.open(fpath) as f:
                raw = f.read().decode('utf-8')
            chunk = _slice(raw, min(FILE_SLICE_CHARS, budget))
            label = PurePosixPath(fpath).name
            parts.append(f'### {label}\n{chunk}')
            budget -= len(chunk)
        except Exception as exc:
            logger.warning('context_loader: failed to read %s: %s', fpath, exc)

    if not parts:
        return ''

    label = subfolder or context.slug
    return f'## Context files: {label}\n\n' + '\n\n'.join(parts)


def _load_capture_skill() -> str:
    """Load the capture skill file. Tries media/ first, then the checked-in fallback."""
    paths = [
        Path(settings.MEDIA_ROOT) / 'skills' / 'capture.md',
        Path(settings.BASE_DIR) / 'claude' / 'agents' / 'skills' / 'capture.md',
    ]
    for p in paths:
        if p.exists():
            return p.read_text(encoding='utf-8')
    return '# Capture Skill\nParse capture notes into structured task tool calls.'


def build_enriched_system_context(user, job_context_slug: str, project_slug: str | None = None) -> str:
    """
    Build the stable (cacheable) portion of the system prompt for the capture pipeline.

    Includes the capture skill file + any project notes + any context-level files.
    The dynamic parts (today's date, known contacts, open tasks) are assembled by
    the caller and appended separately so they are NOT included in the cache boundary.

    Returns the combined string. Can be empty string if no notes exist yet.
    """
    from core.models import JobContext
    from tasks.models import Project

    parts = [_load_capture_skill()]
    total_injected = 0

    if project_slug:
        project = (
            Project.objects
            .select_related('context')
            .filter(slug=project_slug, created_by=user)
            .first()
        )
        if project:
            block = load_project_context(user, project)
            if block:
                parts.append(block)
                total_injected += len(block)

    if total_injected < MAX_TOTAL_INJECTED_CHARS:
        ctx = JobContext.objects.filter(slug=job_context_slug).first()
        if ctx:
            block = load_context_files(user, ctx)
            remaining = MAX_TOTAL_INJECTED_CHARS - total_injected
            if block:
                parts.append(block[:remaining])
                total_injected += len(block)

    return '\n\n---\n\n'.join(parts)
