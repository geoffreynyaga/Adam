import json as _json
from pathlib import PurePosixPath

from django.contrib.auth.decorators import login_required
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.http import HttpResponseBadRequest, HttpResponseForbidden, JsonResponse
from django.views.decorators.http import require_GET, require_http_methods

# The note search index is a flat list of .md paths per user. Walking the
# storage tree is one network call per directory on S3, so we cache the walk
# and filter in memory. Short TTL is the safety net for files created outside
# this module (meeting-notes flow, Obsidian sync); note_save invalidates
# directly for files edited in the UI.
_NOTES_INDEX_TTL = 120


def _storage_listdir(path: str) -> tuple[list[str], list[str]]:
    try:
        directories, files = default_storage.listdir(path)
    except (FileNotFoundError, NotADirectoryError, OSError):
        return [], []
    return sorted(directories), sorted(files)


def _path_has_entries(path: str) -> bool:
    directories, files = _storage_listdir(path)
    return bool(directories or files)


def _user_notes_root(user) -> str:
    """Storage-relative root for the notes tree exposed in the UI."""
    notes_root = "notes"
    user_root = f"{notes_root}/{user.email}"

    if _path_has_entries(user_root):
        return user_root

    return notes_root


def _build_tree(directory: str, base: str) -> list:
    """
    Recursively build a JSON-serialisable tree of dicts.
    Skips hidden entries (dot-prefixed names).
    """
    entries = []
    directories, files = _storage_listdir(directory)

    for name in directories:
        if name.startswith("."):
            continue
        child_path = f"{directory}/{name}" if directory else name
        rel = str(PurePosixPath(child_path).relative_to(base))
        entries.append(
            {
                "name": name,
                "type": "folder",
                "path": rel,
                "children": _build_tree(child_path, base),
            }
        )

    for name in files:
        if name.startswith("."):
            continue
        child_path = f"{directory}/{name}" if directory else name
        rel = str(PurePosixPath(child_path).relative_to(base))
        entries.append(
            {
                "name": name,
                "type": "file",
                "path": rel,
            }
        )

    return entries


def _resolve_note_path(root: str, rel_path: str) -> str | None:
    rel_path = rel_path.strip()
    if not rel_path:
        return None

    normalized = PurePosixPath(rel_path)
    if normalized.is_absolute() or ".." in normalized.parts:
        return None

    if normalized == PurePosixPath("."):
        return None

    return str(PurePosixPath(root) / normalized)


def _notes_index_cache_key(user) -> str:
    return f"notes_index:{user.pk}"


def _collect_note_paths(directory: str, base: str, out: list) -> None:
    """Recursively append relative paths of every .md file under `directory`."""
    dirs, files = _storage_listdir(directory)
    for name in files:
        if name.startswith(".") or not name.endswith(".md"):
            continue
        full_path = f"{directory}/{name}"
        out.append(str(PurePosixPath(full_path).relative_to(base)))
    for name in dirs:
        if name.startswith("."):
            continue
        _collect_note_paths(f"{directory}/{name}", base, out)


def _note_index(user) -> list[str]:
    """Flat, cached list of the user's .md note paths (relative to notes root)."""
    key = _notes_index_cache_key(user)
    cached = cache.get(key)
    if cached is not None:
        return cached

    root = _user_notes_root(user)
    paths: list[str] = []
    _collect_note_paths(root, root, paths)
    cache.set(key, paths, _NOTES_INDEX_TTL)
    return paths


@login_required
@require_GET
def note_search(request):
    """
    GET /api/notes/search/?q=<slug>
    Returns relative paths of .md files whose stem contains the query.
    Used to resolve [[wikilink]] slugs to navigable note paths.
    """
    q = request.GET.get("q", "").strip().lower()
    if not q:
        return HttpResponseBadRequest("Missing q parameter")

    exact: list[str] = []
    partial: list[str] = []
    for rel in _note_index(request.user):
        stem = PurePosixPath(rel).stem.lower()
        if q == stem:
            exact.append(rel)
        elif q in stem:
            partial.append(rel)

    return JsonResponse({"matches": exact + partial})


@login_required
@require_GET
def notes_tree(request):
    """
    GET /api/notes/tree/
    Returns the directory tree for the logged-in user's notes folder.
    """
    root = _user_notes_root(request.user)
    if not _path_has_entries(root):
        return JsonResponse(
            {
                "tree": [],
                "debug": {
                    "root": root,
                    "exists": False,
                    "storage": default_storage.__class__.__name__,
                    "user_email": request.user.email,
                },
            }
        )
    tree = _build_tree(root, root)
    return JsonResponse(
        {
            "tree": tree,
            "debug": {
                "root": root,
                "count": len(tree),
                "storage": default_storage.__class__.__name__,
            },
        }
    )


@login_required
@require_GET
def note_content(request):
    """
    GET /api/notes/file/?path=relative/path.md
    Returns the raw text content of a single note file.
    Path traversal is prevented by resolving against the user's notes root.
    """
    rel_path = request.GET.get("path", "").strip()
    if not rel_path:
        return HttpResponseBadRequest("Missing path parameter")

    root = _user_notes_root(request.user)
    storage_path = _resolve_note_path(root, rel_path)
    if not storage_path:
        return HttpResponseForbidden("Access denied")

    if not default_storage.exists(storage_path):
        return HttpResponseBadRequest("Not a file")

    try:
        with default_storage.open(storage_path, "r") as note_file:
            content = note_file.read()
    except UnicodeDecodeError:
        with default_storage.open(storage_path, "rb") as note_file:
            content = note_file.read().decode("latin-1", errors="replace")

    return JsonResponse(
        {"content": content, "path": rel_path, "name": PurePosixPath(storage_path).name}
    )


@login_required
@require_http_methods(["POST"])
def note_save(request):
    """
    POST /api/notes/file/save/
    Body JSON: {"path": "relative/path.md", "content": "..."}
    Writes content back to the file. Path traversal is prevented.
    """
    try:
        body = _json.loads(request.body)
    except (ValueError, KeyError):
        return HttpResponseBadRequest("Invalid JSON body")

    rel_path = body.get("path", "").strip()
    content = body.get("content", "")

    if not rel_path:
        return HttpResponseBadRequest("Missing path")

    root = _user_notes_root(request.user)
    storage_path = _resolve_note_path(root, rel_path)
    if not storage_path:
        return HttpResponseForbidden("Access denied")

    if PurePosixPath(storage_path).suffix != ".md":
        return HttpResponseBadRequest("Only .md files can be saved")

    is_new = not default_storage.exists(storage_path)
    if not is_new:
        default_storage.delete(storage_path)
    default_storage.save(storage_path, ContentFile(content.encode("utf-8")))

    # A new file changes the search index; drop the cache so it rebuilds.
    if is_new:
        cache.delete(_notes_index_cache_key(request.user))

    return JsonResponse({"ok": True, "path": rel_path})
