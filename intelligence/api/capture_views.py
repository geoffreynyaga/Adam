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

import logging
import re
from datetime import date

import anthropic
from decouple import config
from drf_spectacular.utils import extend_schema

logger = logging.getLogger(__name__)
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

        logger.info('capture.process: received request len=%d job_context=%s user=%s', len(raw), job_context, request.user)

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
                logger.info('capture.process: loaded project context slug=%s open_tasks=%d', project_slug, len(open_tasks))
            else:
                logger.warning('capture.process: project slug not found slug=%s', project_slug)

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

        context_text = '\n'.join(context_lines)

        # ── 3. Call Claude ─────────────────────────────────────────────────
        if config('IS_CLAUDE_TESTING', default=False, cast=bool):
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
            from intelligence.context_loader import build_enriched_system_context
            stable_context = build_enriched_system_context(
                request.user, job_context, project_slug=project_slug
            )

            _debug_payload = {'raw': raw[:300], 'job_context': job_context}
            logger.info('capture.process: calling Claude model=claude-sonnet-4-6 max_tokens=4096')
            try:
                client = anthropic.Anthropic(api_key=config('ANTHROPIC_API_KEY'))
                message = client.messages.create(
                    model='claude-sonnet-4-6',
                    max_tokens=4096,
                    system=[
                        # Stable block: skill file + project notes. Cache boundary sits here.
                        # Repeated captures in the same project reuse the cache, saving ~80%
                        # on input tokens for the system prompt portion.
                        {
                            'type': 'text',
                            'text': stable_context,
                            'cache_control': {'type': 'ephemeral'},
                        },
                        # Dynamic block: today's date, job context, contacts, open tasks.
                        # Changes per request so it stays outside the cache boundary.
                        {
                            'type': 'text',
                            'text': context_text,
                        },
                    ],
                    tools=ALL_TOOLS,  # type: ignore[arg-type]
                    messages=[{'role': 'user', 'content': raw}],
                )
            except anthropic.AuthenticationError as e:
                logger.error('capture.process: AuthenticationError %s', e)
                try:
                    AIInteraction.objects.create(
                        user=request.user,
                        raw_input=raw,
                        context=JobContext.objects.filter(slug=job_context).first(),
                        claude_output={},
                        outcome=AIInteraction.Outcome.ERROR,
                        error_detail={**_debug_payload, 'exception': 'AuthenticationError', 'message': str(e)},
                    )
                except Exception as db_err:
                    logger.error('capture.process: failed to save error AIInteraction: %s', db_err, exc_info=True)
                return Response({
                    'error': 'AI service is not configured. Contact the admin.',
                    'debug': {'exception': 'AuthenticationError', 'message': str(e), 'payload': _debug_payload},
                }, status=503)
            except anthropic.RateLimitError as e:
                logger.error('capture.process: RateLimitError %s', e)
                try:
                    AIInteraction.objects.create(
                        user=request.user,
                        raw_input=raw,
                        context=JobContext.objects.filter(slug=job_context).first(),
                        claude_output={},
                        outcome=AIInteraction.Outcome.ERROR,
                        error_detail={**_debug_payload, 'exception': 'RateLimitError', 'message': str(e)},
                    )
                except Exception as db_err:
                    logger.error('capture.process: failed to save error AIInteraction: %s', db_err, exc_info=True)
                return Response({
                    'error': 'AI rate limit reached. Wait a moment and try again.',
                    'debug': {'exception': 'RateLimitError', 'message': str(e), 'payload': _debug_payload},
                }, status=429)
            except anthropic.APIStatusError as e:
                logger.error('capture.process: APIStatusError status=%d %s', e.status_code, e)
                try:
                    AIInteraction.objects.create(
                        user=request.user,
                        raw_input=raw,
                        context=JobContext.objects.filter(slug=job_context).first(),
                        claude_output={},
                        outcome=AIInteraction.Outcome.ERROR,
                        error_detail={**_debug_payload, 'exception': 'APIStatusError', 'status_code': e.status_code, 'message': str(e)},
                    )
                except Exception as db_err:
                    logger.error('capture.process: failed to save error AIInteraction: %s', db_err, exc_info=True)
                return Response({
                    'error': f'AI service error ({e.status_code}). Try again shortly.',
                    'debug': {'exception': 'APIStatusError', 'status_code': e.status_code, 'message': str(e), 'payload': _debug_payload},
                }, status=502)
            except anthropic.APIConnectionError as e:
                logger.error('capture.process: APIConnectionError %s', e)
                try:
                    AIInteraction.objects.create(
                        user=request.user,
                        raw_input=raw,
                        context=JobContext.objects.filter(slug=job_context).first(),
                        claude_output={},
                        outcome=AIInteraction.Outcome.ERROR,
                        error_detail={**_debug_payload, 'exception': 'APIConnectionError', 'message': str(e)},
                    )
                except Exception as db_err:
                    logger.error('capture.process: failed to save error AIInteraction: %s', db_err, exc_info=True)
                return Response({
                    'error': 'Could not reach the AI service. Check your connection.',
                    'debug': {'exception': 'APIConnectionError', 'message': str(e), 'payload': _debug_payload},
                }, status=502)

        # ── 4. Extract tool_use blocks ─────────────────────────────────────
        tool_calls = []
        for block in message.content:
            if block.type == 'tool_use' and block.name == 'create_task':
                if isinstance(block.input, dict):
                    tool_calls.append(block.input)

        logger.info('capture.process: Claude returned %d tool_use block(s)', len(tool_calls))

        if not tool_calls:
            # Log the full Claude response so we can see what it returned instead of tool calls
            raw_content = [
                {'type': getattr(b, 'type', '?'), 'text': getattr(b, 'text', None)}
                for b in message.content
            ]
            logger.warning(
                'capture.process: no create_task tool calls returned raw_len=%d stop_reason=%s content=%s',
                len(raw), getattr(message, 'stop_reason', '?'), raw_content,
            )
            try:
                AIInteraction.objects.create(
                    user=request.user,
                    raw_input=raw,
                    context=JobContext.objects.filter(slug=job_context).first(),
                    claude_output={'blocks': raw_content},
                    outcome=AIInteraction.Outcome.ERROR,
                    error_detail={
                        'exception': 'NoToolCalls',
                        'stop_reason': getattr(message, 'stop_reason', None),
                        'message': 'Claude returned no create_task tool calls.',
                        'claude_content': raw_content,
                        'payload': {'raw': raw[:300], 'job_context': job_context},
                    },
                )
            except Exception as db_err:
                logger.error('capture.process: failed to save 422 AIInteraction: %s', db_err, exc_info=True)
            return Response({
                'error': 'Claude did not return a structured task.',
                'debug': {
                    'exception': 'NoToolCalls',
                    'stop_reason': getattr(message, 'stop_reason', None),
                    'message': 'Claude returned no create_task tool calls.',
                    'claude_content': raw_content,
                    'payload': {'raw': raw[:300], 'job_context': job_context},
                },
            }, status=422)

        # ── 5. Resolve handles + slug ──────────────────────────────────────
        previews = []
        for tool_output in tool_calls:
            collaborator_ids = []
            unresolved_handles = []

            collaborator_tokens = [
                str(token).strip()
                for token in tool_output.get('collaborators', [])
                if str(token).strip()
            ]

            # Fallback: infer @mentions from title if Claude omitted collaborators
            if not collaborator_tokens:
                inferred = [
                    f'@{h}' for h in _extract_handles(tool_output.get('title', ''))
                ]
                seen: set[str] = set()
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
                if contact:
                    collaborator_ids.append(contact.pk)
                    logger.info('capture.process: resolved handle @%s → contact pk=%d', normalized, contact.pk)
                else:
                    unresolved_handles.append(token)
                    logger.warning('capture.process: unresolved handle %s', token)

            collaborator_ids = list(dict.fromkeys(collaborator_ids))

            resolved_project_id = None
            unresolved_project = None
            if slug := tool_output.get('project_slug'):
                proj = Project.objects.filter(
                    slug=str(slug).lstrip('/'), created_by=request.user
                ).first()
                if proj:
                    resolved_project_id = proj.pk
                    logger.info('capture.process: resolved project slug=%s → pk=%d', slug, proj.pk)
                else:
                    unresolved_project = str(slug)
                    logger.warning('capture.process: unresolved project slug=%s', slug)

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

        logger.info('capture.process: returning %d preview(s)', len(previews))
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
        try:
            task = serializer.save(created_by=request.user, source='manual', ai_generated=True)
        except Exception as e:
            logger.error('capture.confirm: failed to save task: %s', e, exc_info=True)
            return Response({'error': 'Failed to save task. Try again.'}, status=500)

        confirmed = dict(task_data)
        user_edits = _build_diff(claude_output, confirmed) if claude_output else {}
        if user_edits:
            outcome = AIInteraction.Outcome.EDITED_THEN_CONFIRMED

        logger.info('capture.confirm: saved task pk=%d outcome=%s edits=%d', task.pk, outcome, len(user_edits))

        try:
            AIInteraction.objects.create(
                user=request.user,
                raw_input=raw_input,
                context=JobContext.objects.filter(slug=job_context).first(),
                claude_output=claude_output,
                confirmed_payload=confirmed,
                user_edits=user_edits or None,
                outcome=outcome,
            )
        except Exception as db_err:
            logger.error('capture.confirm: failed to save AIInteraction: %s', db_err, exc_info=True)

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
        logger.info('capture.discard: user=%s', request.user)
        try:
            AIInteraction.objects.create(
                user=request.user,
                raw_input=data.get('raw', ''),
                context=JobContext.objects.filter(slug=data.get('job_context', '')).first(),
                claude_output=data.get('claude_output') or {},
                confirmed_payload=None,
                user_edits=None,
                outcome=AIInteraction.Outcome.DISCARDED,
            )
        except Exception as db_err:
            logger.error('capture.discard: failed to save AIInteraction: %s', db_err, exc_info=True)
        return Response({'status': 'discarded'})
