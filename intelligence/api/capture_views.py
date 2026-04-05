"""
Capture views — AI-powered quick-capture pipeline.

  POST /api/tasks/capture/process/
    Receives raw text + job_context, calls Claude, returns a structured preview.
    Nothing is saved here.

  POST /api/tasks/capture/confirm/
    Saves the (possibly edited) preview as a Task, logs the AIInteraction diff.

  POST /api/tasks/capture/discard/
    Logs a discard event without saving.
"""

import re
from datetime import date
from pathlib import Path

import anthropic
from decouple import config
from django.conf import settings
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from intelligence.models import AIInteraction
from core.models import JobContext
from intelligence.tools import ALL_TOOLS
from people.models import Contact
from tasks.api.serializers import TaskCreateSerializer, TaskListSerializer
from tasks.models import Project, Task


# ─── Mock message helper ──────────────────────────────────────────────────────

class MockToolUseBlock:
    def __init__(self, input_data):
        self.type = 'tool_use'
        self.name = 'create_task'
        self.input = input_data


class MockMessage:
    def __init__(self, tool_input):
        self.content = [MockToolUseBlock(tool_input)]


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _load_skill():
    skill_paths = [
        Path(settings.MEDIA_ROOT) / 'skills' / 'capture.md',
        Path(settings.BASE_DIR) / 'claude' / 'agents' / 'skills' / 'capture.md',
    ]
    for skill_path in skill_paths:
        if skill_path.exists():
            return skill_path.read_text(encoding='utf-8')
    return '# Capture Skill\nParse capture notes into structured task tool calls.'


def _extract_slug(text):
    match = re.search(r'/([a-zA-Z0-9_-]+)', text)
    return match.group(1) if match else None


def _extract_handles(text: str) -> list[str]:
    """Extract @handles from free text, preserving order and de-duplicating."""
    if not text:
        return []
    found = re.findall(r'@([A-Za-z0-9._-]+)', text)
    seen = set()
    handles = []
    for h in found:
        key = h.lower()
        if key not in seen:
            seen.add(key)
            handles.append(h)
    return handles


def _build_diff(original, confirmed):
    diff = {}
    for key in set(original) | set(confirmed):
        orig_val = original.get(key)
        conf_val = confirmed.get(key)
        if orig_val != conf_val:
            diff[key] = {'from': orig_val, 'to': conf_val}
    return diff


def _truncate(text: str, max_length: int) -> str:
    """Truncate at the last word boundary before max_length to avoid serializer validation failures."""
    if not text or len(text) <= max_length:
        return text
    truncated = text[:max_length]
    # Step back to the last space so we don't cut mid-word
    last_space = truncated.rfind(' ')
    return truncated[:last_space].rstrip() if last_space > 0 else truncated


# ─── ProcessCaptureView ───────────────────────────────────────────────────────

class ProcessCaptureView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Capture'],
        summary='Process a capture note with Claude',
        description="""
            Sends raw capture text to Claude. Returns a structured preview payload for user review.
            Nothing is saved — call `confirm/` to save after review.

            **Flow:**
            1. Extract `/slug` from text if present, load project + open tasks as context
            2. Call Claude with the capture skill file + tool schema
            3. Resolve `@handles` → Contact IDs (unresolved ones flagged)
            4. Resolve `/slug` → Project ID (unresolved slug flagged)
            5. Return preview for browser
        """,
    )
    def post(self, request):
        data = request.data
        raw = data.get('raw', '').strip()
        job_context = data.get('job_context', '').strip()

        if not raw:
            return Response({'error': 'raw text is required'}, status=400)
        if not job_context:
            return Response({'error': 'job_context is required'}, status=400)

        # ── 1. Project context ─────────────────────────────────────────────
        project_slug = _extract_slug(raw)
        project_context = None
        if project_slug:
            project = Project.objects.filter(
                slug=project_slug, created_by=request.user
            ).first()
            if project:
                open_tasks = list(
                    Task.objects.filter(project=project, status='active')
                    .values('title', 'priority', 'deadline')[:10]
                )
                project_context = {
                    'id': project.pk,
                    'title': project.title,
                    'context_slug': project.context.slug if project.context else '',
                    'open_tasks': open_tasks,
                }

        # ── 2. Build Claude context ────────────────────────────────────────
        today = date.today().isoformat()
        context_lines = [f'Today: {today}', f'Job context: {job_context}']
        if project_context:
            context_lines.append(
                f'Project: {project_context["title"]} ({project_context["context_slug"]})'
            )
            if project_context['open_tasks']:
                context_lines.append('  Open tasks in this project:')
                for t in project_context['open_tasks']:
                    dl = f', due {str(t["deadline"])[:10]}' if t['deadline'] else ''
                    context_lines.append(f'    - {t["title"]} (priority {t["priority"]}{dl})')

        # Inject known contacts so Claude can match names/spellings to real handles
        known_contacts = list(
            Contact.objects.filter(created_by=request.user)
            .values('full_name', 'handle')
            .order_by('full_name')
        )
        if known_contacts:
            context_lines.append('Known contacts (full name → @handle):')
            for c in known_contacts:
                if c['handle']:
                    context_lines.append(f'  - {c["full_name"]} → @{c["handle"]}')

        skill_text = _load_skill()
        context_text = '\n'.join(context_lines)

        # ── 3. Call Claude ─────────────────────────────────────────────────
        if config('IS_CLAUDE_TESTING', default=False, cast=bool):
            # Mock response for testing
            message = MockMessage({
                'title': f'Captured: {raw[:50]}',
                'job_context': job_context,
                'priority': 3,
                'deadline': None,
                'estimated_minutes': 30,
                'collaborators': [],
                'project_slug': project_slug or None,
                'ai_description': '**Mock capture.** No real AI description in test mode.',
            })
        else:
            # Real API call
            try:
                client = anthropic.Anthropic(api_key=config('ANTHROPIC_API_KEY'))
                message = client.messages.create(
                    model='claude-haiku-4-5-20251001',
                    max_tokens=1024,
                    system=f'{skill_text}\n\n---\n\n{context_text}',
                    tools=ALL_TOOLS,  # type: ignore[arg-type]
                    messages=[{'role': 'user', 'content': raw}],
                )
            except anthropic.AuthenticationError:
                return Response({'error': 'AI service is not configured. Contact the admin.'}, status=503)
            except anthropic.RateLimitError:
                return Response({'error': 'AI rate limit reached. Wait a moment and try again.'}, status=429)
            except anthropic.APIStatusError as e:
                return Response({'error': f'AI service error ({e.status_code}). Try again shortly.'}, status=502)
            except anthropic.APIConnectionError:
                return Response({'error': 'Could not reach the AI service. Check your connection.'}, status=502)

        # ── 4. Extract tool_use blocks ─────────────────────────────────────
        tool_calls = []
        for block in message.content:
            if block.type == 'tool_use' and block.name == 'create_task':
                if isinstance(block.input, dict):
                    tool_calls.append(block.input)

        if not tool_calls:
            return Response({'error': 'Claude did not return a structured task.'}, status=422)

        # ── 5. Resolve handles + slug ──────────────────────────────────────
        previews = []
        for tool_output in tool_calls:
            collaborator_ids = []
            unresolved_handles = []

            # Primary path: collaborators from tool output
            collaborator_tokens = [
                str(token).strip()
                for token in tool_output.get('collaborators', [])
                if str(token).strip()
            ]

            # Fallback path: if Claude omitted collaborators, infer from @mentions in title/raw text
            if not collaborator_tokens:
                inferred = [
                    f'@{h}' for h in (
                        _extract_handles(tool_output.get('title', ''))
                        + _extract_handles(raw)
                    )
                ]
                seen = set()
                collaborator_tokens = []
                for token in inferred:
                    key = token.lstrip('@').lower()
                    if key not in seen:
                        seen.add(key)
                        collaborator_tokens.append(token)

            for raw_handle in collaborator_tokens:
                token = str(raw_handle).strip()
                normalized = token.lstrip('@')
                contact = Contact.objects.filter(
                    handle__iexact=normalized, created_by=request.user
                ).first()

                # If token is a plain name rather than @handle, try a best-effort name match
                if not contact and '@' not in token:
                    contact = Contact.objects.filter(
                        full_name__icontains=token,
                        created_by=request.user,
                    ).order_by('id').first()

                if contact:
                    collaborator_ids.append(contact.pk)
                else:
                    unresolved_handles.append(token)

            # Ensure stable, de-duplicated IDs in payload
            collaborator_ids = list(dict.fromkeys(collaborator_ids))

            resolved_project_id = None
            unresolved_project = None
            if slug := tool_output.get('project_slug'):
                proj = Project.objects.filter(
                    slug=str(slug).lstrip('/'), created_by=request.user
                ).first()
                if proj:
                    resolved_project_id = proj.pk
                else:
                    unresolved_project = str(slug)

            previews.append({
                'claude_output': tool_output,
                'task': {
                    'title': _truncate(tool_output.get('title', ''), 255),
                    'job_context': tool_output.get('job_context', job_context),
                    'priority': tool_output.get('priority', 3),
                    'deadline': tool_output.get('deadline'),
                    'estimated_minutes': tool_output.get('estimated_minutes', 30),
                    'collaborator_ids': collaborator_ids,
                    'project_id': resolved_project_id,
                    'source': 'manual',
                    'ai_description': tool_output.get('ai_description', ''),
                },
                'warnings': {
                    'unresolved_handles': unresolved_handles,
                    'unresolved_project': unresolved_project,
                },
            })

        return Response({'previews': previews, 'raw': raw, 'job_context': job_context})


# ─── ConfirmCaptureView ───────────────────────────────────────────────────────

class ConfirmCaptureView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Capture'],
        summary='Confirm and save a capture preview',
        description='Saves the (possibly edited) task. Logs the AIInteraction diff.',
    )
    def post(self, request):
        data = request.data
        task_data = data.get('task')
        claude_output = data.get('claude_output') or {}
        raw_input = data.get('raw', '')
        job_context = data.get('job_context', '')
        outcome = data.get('outcome') or AIInteraction.Outcome.CONFIRMED

        if not task_data:
            return Response({'error': 'task payload is required'}, status=400)

        serializer = TaskCreateSerializer(data=task_data)
        serializer.is_valid(raise_exception=True)
        task = serializer.save(created_by=request.user, source='manual', ai_generated=True)

        confirmed = dict(task_data)
        user_edits = _build_diff(claude_output, confirmed) if claude_output else {}
        if user_edits:
            outcome = AIInteraction.Outcome.EDITED_THEN_CONFIRMED

        AIInteraction.objects.create(
            user=request.user,
            raw_input=raw_input,
            context=JobContext.objects.filter(slug=job_context).first(),
            claude_output=claude_output,
            confirmed_payload=confirmed,
            user_edits=user_edits or None,
            outcome=outcome,
        )

        return Response(TaskListSerializer(task).data, status=201)


# ─── DiscardCaptureView ───────────────────────────────────────────────────────

class DiscardCaptureView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=['Capture'],
        summary='Discard a capture preview',
        description='Logs the discard without saving a task.',
    )
    def post(self, request):
        data = request.data
        AIInteraction.objects.create(
            user=request.user,
            raw_input=data.get('raw', ''),
            context=JobContext.objects.filter(slug=data.get('job_context', '')).first(),
            claude_output=data.get('claude_output') or {},
            confirmed_payload=None,
            user_edits=None,
            outcome=AIInteraction.Outcome.DISCARDED,
        )
        return Response({'status': 'discarded'})
