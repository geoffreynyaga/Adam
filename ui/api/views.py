from pathlib import Path

from django.conf import settings
from django.contrib.auth.decorators import login_required
from django.http import HttpResponseBadRequest, HttpResponseForbidden, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_http_methods


def _user_notes_root(user) -> Path:
    """Absolute path to this user's notes folder inside media/notes/."""
    return Path(settings.MEDIA_ROOT) / 'notes' / user.email


def _build_tree(directory: Path, base: Path) -> list:
    """
    Recursively build a JSON-serialisable tree of dicts.
    Skips hidden entries (dot-prefixed names).
    """
    entries = []
    try:
        items = sorted(directory.iterdir(), key=lambda p: (p.is_file(), p.name.lower()))
    except PermissionError:
        return entries

    for item in items:
        if item.name.startswith('.'):
            continue
        rel = str(item.relative_to(base))
        if item.is_dir():
            entries.append({
                'name': item.name,
                'type': 'folder',
                'path': rel,
                'children': _build_tree(item, base),
            })
        else:
            entries.append({
                'name': item.name,
                'type': 'file',
                'path': rel,
            })
    return entries


@login_required
@require_GET
def notes_tree(request):
    """
    GET /api/notes/tree/
    Returns the directory tree for the logged-in user's notes folder.
    """
    root = _user_notes_root(request.user)
    if not root.exists():
        return JsonResponse({
            'tree': [],
            'debug': {
                'root': str(root),
                'exists': False,
                'media_root': str(settings.MEDIA_ROOT),
                'user_email': request.user.email,
            }
        })
    tree = _build_tree(root, root)
    return JsonResponse({'tree': tree, 'debug': {'root': str(root), 'count': len(tree)}})


@login_required
@require_GET
def note_content(request):
    """
    GET /api/notes/file/?path=relative/path.md
    Returns the raw text content of a single note file.
    Path traversal is prevented by resolving against the user's notes root.
    """
    rel_path = request.GET.get('path', '').strip()
    if not rel_path:
        return HttpResponseBadRequest('Missing path parameter')

    root = _user_notes_root(request.user)
    # Resolve and confirm the target is strictly inside the user's notes dir
    try:
        resolved = (root / rel_path).resolve()
        root_resolved = root.resolve()
        resolved.relative_to(root_resolved)  # raises ValueError if outside
    except (ValueError, OSError):
        return HttpResponseForbidden('Access denied')

    if not resolved.is_file():
        return HttpResponseBadRequest('Not a file')

    try:
        content = resolved.read_text(encoding='utf-8')
    except UnicodeDecodeError:
        content = resolved.read_text(encoding='latin-1', errors='replace')

    return JsonResponse({'content': content, 'path': rel_path, 'name': resolved.name})


@login_required
@require_http_methods(['POST'])
def note_save(request):
    """
    POST /api/notes/file/save/
    Body JSON: {"path": "relative/path.md", "content": "..."}
    Writes content back to the file. Path traversal is prevented.
    """
    import json as _json
    try:
        body = _json.loads(request.body)
    except (ValueError, KeyError):
        return HttpResponseBadRequest('Invalid JSON body')

    rel_path = body.get('path', '').strip()
    content = body.get('content', '')

    if not rel_path:
        return HttpResponseBadRequest('Missing path')

    root = _user_notes_root(request.user)
    try:
        resolved = (root / rel_path).resolve()
        root_resolved = root.resolve()
        resolved.relative_to(root_resolved)
    except (ValueError, OSError):
        return HttpResponseForbidden('Access denied')

    if not resolved.suffix == '.md':
        return HttpResponseBadRequest('Only .md files can be saved')

    resolved.write_text(content, encoding='utf-8')
    return JsonResponse({'ok': True, 'path': rel_path})
