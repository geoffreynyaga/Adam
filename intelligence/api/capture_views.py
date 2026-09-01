"""
Capture views — AI-powered quick-capture pipeline.

  POST /api/tasks/capture/process/
    Receives raw text + job_context, calls Claude, returns a structured preview.
    High-confidence completed captures are saved immediately as completed tasks.
    Voice captures are saved immediately because the native flow has no review UI.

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
from django.db.models import Q
from drf_spectacular.utils import extend_schema
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.capture_logging import log_capture_io
from core.models import JobContext
from intelligence.models import AIInteraction
from intelligence.services.capture import create_capture_task_bundle
from intelligence.tools import ALL_TOOLS
from people.models import Contact
from tasks.api.serializers import TaskListSerializer
from tasks.models import Project, Task, TaskStatus

logger = logging.getLogger(__name__)

AUTO_DONE_CONFIDENCE = 0.85
COMPLETED_CAPTURE_RE = re.compile(
    r"^\s*(?:i|we)?\s*(?:just|already)?\s*"
    r"(?:closed|responded(?:\s+to)?|replied(?:\s+to)?|sent|submitted|fixed|paid|called|finished|resolved|merged)\b",
    re.IGNORECASE,
)


# ─── Mock message helper ──────────────────────────────────────────────────────


class MockToolUseBlock:
    def __init__(self, input_data):
        self.type = "tool_use"
        self.name = "create_task"
        self.input = input_data


class MockMessage:
    def __init__(self, tool_input):
        self.content = [MockToolUseBlock(tool_input)]


# ─── Helpers ──────────────────────────────────────────────────────────────────


def _extract_slug(text):
    match = re.search(r"/([a-zA-Z0-9_-]+)", text)
    return match.group(1) if match else None


def _extract_handles(text: str) -> list[str]:
    """Extract @handles from free text, preserving order and de-duplicating."""
    if not text:
        return []
    found = re.findall(r"@([A-Za-z0-9._-]+)", text)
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
            diff[key] = {"from": orig_val, "to": conf_val}
    return diff


def _truncate(text: str, max_length: int) -> str:
    """Truncate at the last word boundary before max_length to avoid serializer validation failures."""
    if not text or len(text) <= max_length:
        return text
    truncated = text[:max_length]
    last_space = truncated.rfind(" ")
    return truncated[:last_space].rstrip() if last_space > 0 else truncated


def _normalise_capture_status(value: str | None) -> str:
    if not value:
        return TaskStatus.ACTIVE
    status = str(value).strip().lower()
    if status in ("done", "complete", "completed"):
        return TaskStatus.COMPLETED
    return TaskStatus.ACTIVE


def _coerce_confidence(value) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def _mock_completion_fields(raw: str) -> dict:
    if not COMPLETED_CAPTURE_RE.search(raw):
        return {"status": TaskStatus.ACTIVE, "confidence": 0.4}
    return {
        "status": TaskStatus.COMPLETED,
        "completion_signal": _truncate(raw, 100),
        "confidence": 0.95,
    }


def _raw_completion_hint(raw: str) -> dict | None:
    if not COMPLETED_CAPTURE_RE.search(raw):
        return None
    return {
        "status": TaskStatus.COMPLETED,
        "completion_signal": _truncate(raw, 100),
        "confidence": 0.9,
    }


def _log_capture_interaction(
    *, user, raw_input, job_context, claude_output, confirmed_payload, outcome, user_edits=None
):
    try:
        AIInteraction.objects.create(
            user=user,
            raw_input=raw_input,
            context=JobContext.objects.filter(slug=job_context).first(),
            claude_output=claude_output,
            confirmed_payload=confirmed_payload,
            user_edits=user_edits or None,
            outcome=outcome,
        )
    except Exception as db_err:
        logger.error("capture: failed to save AIInteraction: %s", db_err, exc_info=True)


def _contact_hint_line(contact) -> str:
    line = f'handle: {contact.handle or "none"} | name: {contact.full_name}'
    if contact.aliases:
        line += f" | aliases: {contact.aliases}"
    if contact.description:
        line += f" | desc: {contact.description.strip()}"
    if contact.context:
        line += f" | context: {contact.context.slug}"
    return line


def _extract_task_contact_hints(user, raw: str) -> str:
    """
    Build contact hints for Claude task capture.
    @mentions found: inject only those contacts.
    No @mentions: inject the full active roster so Claude can infer collaborators.
    """
    base_qs = (
        Contact.objects.filter(
            Q(created_by=user) | Q(created_by__isnull=True),
            is_active=True,
        )
        .select_related("context")
        .order_by("full_name")
    )

    mentioned_handles = re.findall(r"@(\w+)", raw)
    if mentioned_handles:
        lines = []
        for handle in mentioned_handles:
            contact = base_qs.filter(handle__iexact=handle).first()
            if not contact:
                for c in base_qs.exclude(aliases=""):
                    if handle.lower() in c.parsed_aliases():
                        contact = c
                        break
            if contact:
                lines.append(_contact_hint_line(contact))
        if not lines:
            return ""
        header = "[People mentioned — use their exact handle in the collaborators array if >=95% confident of match. Match on name, handle, alias, or desc:]"
        return header + "\n" + "\n".join(lines)

    contacts = list(base_qs)
    if not contacts:
        return ""
    header = "[Known contacts — include their @handle in collaborators when the capture references them. Match on name, handle, alias, OR desc field:]"
    return header + "\n" + "\n".join(_contact_hint_line(c) for c in contacts)


def _extract_task_project_hints(user) -> str:
    projects = list(
        Project.objects.filter(created_by=user, status="active")
        .select_related("context")
        .order_by("title")[:40]
    )
    if not projects:
        return ""

    lines = []
    for project in projects:
        line = f"slug: {project.slug} | title: {project.title}"
        if project.context:
            line += f" | context: {project.context.slug}"
        if project.description:
            line += f" | desc: {_truncate(project.description.strip(), 160)}"
        lines.append(line)

    return (
        "[Known projects — for voice captures, set project_slug only when the spoken text "
        "matches a project title/slug/description with high confidence:]\n" + "\n".join(lines)
    )


def _resolve_collaborator(user, token: str):
    """
    Resolve a single collaborator token (@handle or name) to a Contact.
    Priority: handle match -> full name match -> alias match.
    """
    base_qs = Contact.objects.filter(
        Q(created_by=user) | Q(created_by__isnull=True),
        is_active=True,
    )
    handle = token.lstrip("@").strip()
    if not handle:
        return None

    contact = base_qs.filter(handle__iexact=handle).first()
    if contact:
        return contact

    contact = base_qs.filter(full_name__iexact=handle).first()
    if contact:
        return contact

    needle = handle.lower()
    for c in base_qs.exclude(aliases=""):
        if needle in c.parsed_aliases():
            return c

    return None


def _task_spoken_response(*, saved: int, previews: int) -> str:
    if saved == 0 and previews == 0:
        return "Nothing was captured. Try again."
    if saved == 1 and previews == 0:
        return "Saved. I added that task."
    if saved > 1 and previews == 0:
        return f"Saved. I added {saved} tasks."
    if saved == 0 and previews > 0:
        noun = "item needs" if previews == 1 else "items need"
        return f"{previews} {noun} your review."
    noun = "task" if saved == 1 else "tasks"
    review_noun = "item needs" if previews == 1 else "items need"
    return f"I added {saved} {noun}. {previews} {review_noun} your review."


# ─── ProcessCaptureView ───────────────────────────────────────────────────────


class ProcessCaptureView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Capture"],
        summary="Process a capture note with Claude",
        description="""
            Sends raw capture text to Claude. Returns a structured preview payload for user review.
            High-confidence completed captures are saved immediately; active/ambiguous captures
            are returned as previews for review.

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
        raw = data.get("raw", "").strip()
        is_voice = bool(data.get("is_voice") or data.get("source") == "voice")
        job_context = data.get("job_context", "").strip()
        requested_options = data.get("job_context_options") or []
        requested_option_slugs = [
            str(slug).strip()
            for slug in requested_options
            if isinstance(slug, str) and str(slug).strip()
        ]
        context_options = list(JobContext.objects.all().order_by("name"))
        context_slugs = [ctx.slug for ctx in context_options]
        context_slug_set = set(context_slugs)
        prompt_context_slugs = [
            slug for slug in requested_option_slugs if slug in context_slug_set
        ] or context_slugs
        default_context = getattr(request.user, "default_job_context", None)
        default_context_slug = default_context.slug if default_context else ""

        logger.info(
            "capture.process: received request len=%d job_context=%s user=%s",
            len(raw),
            job_context,
            request.user,
        )

        if not raw:
            return Response({"error": "raw text is required"}, status=400)
        if not job_context:
            job_context = default_context_slug
        if job_context and job_context not in context_slugs:
            job_context = default_context_slug
        if not job_context and context_slugs:
            job_context = context_slugs[0]

        # ── 1. Project context ─────────────────────────────────────────────
        project_slug = _extract_slug(raw)
        project_context = None
        if project_slug:
            project = Project.objects.filter(slug=project_slug, created_by=request.user).first()
            if project:
                open_tasks = list(
                    Task.objects.filter(project=project, status="active").values(
                        "title", "priority", "deadline"
                    )[:10]
                )
                project_context = {
                    "id": project.pk,
                    "title": project.title,
                    "context_slug": project.context.slug if project.context else "",
                    "open_tasks": open_tasks,
                }
                logger.info(
                    "capture.process: loaded project context slug=%s open_tasks=%d",
                    project_slug,
                    len(open_tasks),
                )
            else:
                logger.warning("capture.process: project slug not found slug=%s", project_slug)

        # ── 2. Build Claude context ────────────────────────────────────────
        today = date.today().isoformat()
        context_lines = [
            f"Today: {today}",
            f"Capture source: {'voice' if is_voice else 'text'}",
            f"Default job context: {job_context or 'none'}",
            "Available job_context_options: "
            + (", ".join(prompt_context_slugs) if prompt_context_slugs else "none configured"),
            (
                "Use the default job_context when the note is ambiguous. "
                "Override it only when the note clearly belongs to another available context."
            ),
        ]
        if is_voice:
            context_lines.append(
                "This came from speech-to-text. Tolerate minor transcription errors, homophones, "
                "missing punctuation, and casual spoken phrasing."
            )
            context_lines.append(
                "If the transcript includes 'Hey Adam', treat it as a wake phrase/address to the "
                "assistant LLM. Do not include Adam as a collaborator or preserve that phrase in "
                "the task title."
            )
        if project_context:
            context_lines.append(
                f'Project: {project_context["title"]} ({project_context["context_slug"]})'
            )
            if project_context["open_tasks"]:
                context_lines.append("  Open tasks in this project:")
                for t in project_context["open_tasks"]:
                    dl = f', due {str(t["deadline"])[:10]}' if t["deadline"] else ""
                    context_lines.append(f'    - {t["title"]} (priority {t["priority"]}{dl})')

        context_text = "\n".join(context_lines)

        contact_hints = _extract_task_contact_hints(request.user, raw)
        hint_blocks = [
            block
            for block in [
                contact_hints,
                _extract_task_project_hints(request.user) if is_voice else "",
            ]
            if block
        ]
        raw_for_claude = f"{raw}\n\n" + "\n\n".join(hint_blocks) if hint_blocks else raw
        logger.debug("capture.process: contact_hints=%r", contact_hints)

        # ── 3. Call Claude ─────────────────────────────────────────────────
        if config("IS_CLAUDE_TESTING", default=False, cast=bool):
            mock_completion = _mock_completion_fields(raw)
            message = MockMessage(
                {
                    "title": f"Captured: {raw[:50]}",
                    "job_context": job_context,
                    "priority": 3,
                    "deadline": None,
                    "estimated_minutes": 30,
                    "collaborators": [],
                    "project_slug": project_slug or None,
                    "ai_description": "**Mock capture.** No real AI description in test mode.",
                    **mock_completion,
                }
            )
        else:
            from intelligence.context_loader import build_enriched_system_context

            stable_context = build_enriched_system_context(
                request.user, job_context, project_slug=project_slug
            )

            _debug_payload = {"raw": raw[:300], "job_context": job_context}
            logger.info("capture.process: calling Claude model=claude-sonnet-4-6 max_tokens=4096")
            try:
                client = anthropic.Anthropic(api_key=config("ANTHROPIC_API_KEY"))
                message = client.messages.create(
                    model="claude-sonnet-4-6",
                    max_tokens=4096,
                    system=[
                        {
                            "type": "text",
                            "text": stable_context,
                            "cache_control": {"type": "ephemeral"},
                        },
                        {
                            "type": "text",
                            "text": context_text,
                        },
                    ],
                    tools=ALL_TOOLS,  # type: ignore[arg-type]
                    tool_choice={"type": "tool", "name": "create_task"},
                    messages=[{"role": "user", "content": raw_for_claude}],
                )
            except anthropic.AuthenticationError as e:
                logger.error("capture.process: AuthenticationError %s", e)
                try:
                    AIInteraction.objects.create(
                        user=request.user,
                        raw_input=raw,
                        context=JobContext.objects.filter(slug=job_context).first(),
                        claude_output={},
                        outcome=AIInteraction.Outcome.ERROR,
                        error_detail={
                            **_debug_payload,
                            "exception": "AuthenticationError",
                            "message": str(e),
                        },
                    )
                except Exception as db_err:
                    logger.error(
                        "capture.process: failed to save error AIInteraction: %s",
                        db_err,
                        exc_info=True,
                    )
                return Response(
                    {
                        "error": "AI service is not configured. Contact the admin.",
                        "debug": {
                            "exception": "AuthenticationError",
                            "message": str(e),
                            "payload": _debug_payload,
                        },
                    },
                    status=503,
                )
            except anthropic.RateLimitError as e:
                logger.error("capture.process: RateLimitError %s", e)
                try:
                    AIInteraction.objects.create(
                        user=request.user,
                        raw_input=raw,
                        context=JobContext.objects.filter(slug=job_context).first(),
                        claude_output={},
                        outcome=AIInteraction.Outcome.ERROR,
                        error_detail={
                            **_debug_payload,
                            "exception": "RateLimitError",
                            "message": str(e),
                        },
                    )
                except Exception as db_err:
                    logger.error(
                        "capture.process: failed to save error AIInteraction: %s",
                        db_err,
                        exc_info=True,
                    )
                return Response(
                    {
                        "error": "AI rate limit reached. Wait a moment and try again.",
                        "debug": {
                            "exception": "RateLimitError",
                            "message": str(e),
                            "payload": _debug_payload,
                        },
                    },
                    status=429,
                )
            except anthropic.APIStatusError as e:
                logger.error("capture.process: APIStatusError status=%d %s", e.status_code, e)
                try:
                    AIInteraction.objects.create(
                        user=request.user,
                        raw_input=raw,
                        context=JobContext.objects.filter(slug=job_context).first(),
                        claude_output={},
                        outcome=AIInteraction.Outcome.ERROR,
                        error_detail={
                            **_debug_payload,
                            "exception": "APIStatusError",
                            "status_code": e.status_code,
                            "message": str(e),
                        },
                    )
                except Exception as db_err:
                    logger.error(
                        "capture.process: failed to save error AIInteraction: %s",
                        db_err,
                        exc_info=True,
                    )
                return Response(
                    {
                        "error": f"AI service error ({e.status_code}). Try again shortly.",
                        "debug": {
                            "exception": "APIStatusError",
                            "status_code": e.status_code,
                            "message": str(e),
                            "payload": _debug_payload,
                        },
                    },
                    status=502,
                )
            except anthropic.APIConnectionError as e:
                logger.error("capture.process: APIConnectionError %s", e)
                try:
                    AIInteraction.objects.create(
                        user=request.user,
                        raw_input=raw,
                        context=JobContext.objects.filter(slug=job_context).first(),
                        claude_output={},
                        outcome=AIInteraction.Outcome.ERROR,
                        error_detail={
                            **_debug_payload,
                            "exception": "APIConnectionError",
                            "message": str(e),
                        },
                    )
                except Exception as db_err:
                    logger.error(
                        "capture.process: failed to save error AIInteraction: %s",
                        db_err,
                        exc_info=True,
                    )
                return Response(
                    {
                        "error": "Could not reach the AI service. Check your connection.",
                        "debug": {
                            "exception": "APIConnectionError",
                            "message": str(e),
                            "payload": _debug_payload,
                        },
                    },
                    status=502,
                )

        # ── 4. Extract tool_use blocks ─────────────────────────────────────
        tool_calls = []
        for block in message.content:
            if (
                block.type == "tool_use"
                and block.name == "create_task"
                and isinstance(block.input, dict)
            ):
                tool_calls.append(block.input)

        logger.info("capture.process: Claude returned %d tool_use block(s)", len(tool_calls))

        log_capture_io(
            "task",
            user=request.user,
            source="voice" if is_voice else "text",
            raw=raw,
            output={"tasks": tool_calls},
            extra={
                "stop_reason": getattr(message, "stop_reason", None),
                "raw_content": [
                    {"type": getattr(b, "type", "?"), "text": getattr(b, "text", None)}
                    for b in message.content
                ],
            },
        )

        if not tool_calls:
            # Log the full Claude response so we can see what it returned instead of tool calls
            raw_content = [
                {"type": getattr(b, "type", "?"), "text": getattr(b, "text", None)}
                for b in message.content
            ]
            logger.warning(
                "capture.process: no create_task tool calls returned raw_len=%d stop_reason=%s content=%s",
                len(raw),
                getattr(message, "stop_reason", "?"),
                raw_content,
            )
            try:
                AIInteraction.objects.create(
                    user=request.user,
                    raw_input=raw,
                    context=JobContext.objects.filter(slug=job_context).first(),
                    claude_output={"blocks": raw_content},
                    outcome=AIInteraction.Outcome.ERROR,
                    error_detail={
                        "exception": "NoToolCalls",
                        "stop_reason": getattr(message, "stop_reason", None),
                        "message": "Claude returned no create_task tool calls.",
                        "claude_content": raw_content,
                        "payload": {"raw": raw[:300], "job_context": job_context},
                    },
                )
            except Exception as db_err:
                logger.error(
                    "capture.process: failed to save 422 AIInteraction: %s", db_err, exc_info=True
                )
            return Response(
                {
                    "error": "Claude did not return a structured task.",
                    "debug": {
                        "exception": "NoToolCalls",
                        "stop_reason": getattr(message, "stop_reason", None),
                        "message": "Claude returned no create_task tool calls.",
                        "claude_content": raw_content,
                        "payload": {"raw": raw[:300], "job_context": job_context},
                    },
                },
                status=422,
            )

        # ── 5. Resolve handles + slug ──────────────────────────────────────
        previews = []
        auto_completed = []
        auto_saved = []
        for tool_output in tool_calls:
            collaborator_ids = []
            unresolved_handles = []

            collaborator_tokens = [
                str(token).strip()
                for token in tool_output.get("collaborators", [])
                if str(token).strip()
            ]

            # Fallback: infer @mentions from title if Claude omitted collaborators
            if not collaborator_tokens:
                inferred = [f"@{h}" for h in _extract_handles(tool_output.get("title", ""))]
                seen: set[str] = set()
                collaborator_tokens = []
                for token in inferred:
                    key = token.lstrip("@").lower()
                    if key not in seen:
                        seen.add(key)
                        collaborator_tokens.append(token)

            for raw_handle in collaborator_tokens:
                token = str(raw_handle).strip()
                contact = _resolve_collaborator(request.user, token)
                if contact:
                    collaborator_ids.append(contact.pk)
                    logger.info("capture.process: resolved %s → contact pk=%s", token, contact.pk)
                else:
                    unresolved_handles.append(token)
                    logger.warning("capture.process: unresolved collaborator %s", token)

            collaborator_ids = list(dict.fromkeys(collaborator_ids))

            resolved_project_id = None
            unresolved_project = None
            if slug := tool_output.get("project_slug"):
                proj = Project.objects.filter(
                    slug=str(slug).lstrip("/"), created_by=request.user
                ).first()
                if proj:
                    resolved_project_id = proj.pk
                    logger.info("capture.process: resolved project slug=%s → pk=%d", slug, proj.pk)
                else:
                    unresolved_project = str(slug)
                    logger.warning("capture.process: unresolved project slug=%s", slug)

            raw_status = tool_output.get("status")
            capture_status = _normalise_capture_status(raw_status)
            completion_signal = _truncate(tool_output.get("completion_signal", ""), 100)
            confidence = _coerce_confidence(tool_output.get("confidence"))
            raw_completion_hint = _raw_completion_hint(raw)
            if raw_status is None and raw_completion_hint:
                capture_status = raw_completion_hint["status"]
                completion_signal = completion_signal or raw_completion_hint["completion_signal"]
                confidence = max(confidence, raw_completion_hint["confidence"])
            elif capture_status == TaskStatus.COMPLETED and raw_completion_hint:
                completion_signal = completion_signal or raw_completion_hint["completion_signal"]
                confidence = max(confidence, raw_completion_hint["confidence"])

            chosen_context_slug = str(tool_output.get("job_context") or "").strip()
            if chosen_context_slug not in context_slugs:
                chosen_context_slug = job_context
            if not chosen_context_slug and context_slugs:
                chosen_context_slug = context_slugs[0]

            is_high_stakes = bool(tool_output.get("is_high_stakes", False))
            task_payload = {
                "title": _truncate(tool_output.get("title", ""), 255),
                "context_slug": chosen_context_slug or None,
                "priority": tool_output.get("priority", 3),
                "deadline": tool_output.get("deadline"),
                "estimated_minutes": tool_output.get("estimated_minutes", 30),
                "collaborator_ids": collaborator_ids,
                "project_id": resolved_project_id,
                "source": "manual",
                "ai_description": tool_output.get("ai_description", ""),
                "status": capture_status,
                "completion_signal": completion_signal
                if capture_status == TaskStatus.COMPLETED
                else "",
                "is_high_stakes": is_high_stakes,
                "stakes_reason": _truncate(tool_output.get("stakes_reason", ""), 200)
                if is_high_stakes
                else "",
            }

            subtasks = []
            for order, raw_subtask in enumerate(tool_output.get("subtasks", []) or []):
                if not isinstance(raw_subtask, dict):
                    continue
                subtask_title = _truncate(str(raw_subtask.get("title", "")).strip(), 255)
                if subtask_title:
                    subtasks.append({"title": subtask_title, "order": order})
            if subtasks:
                task_payload["subtasks"] = subtasks

            raw_new_project = tool_output.get("new_project")
            if (
                not resolved_project_id
                and isinstance(raw_new_project, dict)
                and str(raw_new_project.get("title", "")).strip()
            ):
                task_payload["new_project"] = {
                    "title": _truncate(str(raw_new_project["title"]).strip(), 255),
                    "description": str(raw_new_project.get("description", "")).strip(),
                }
                # A valid new-project proposal is the resolution, not a missing-project warning.
                unresolved_project = None

            if capture_status == TaskStatus.COMPLETED and confidence >= AUTO_DONE_CONFIDENCE:
                bundle = create_capture_task_bundle(
                    user=request.user,
                    task_data=task_payload,
                    serializer_context={"request": request},
                )
                task = bundle.task
                confirmed = dict(task_payload)
                _log_capture_interaction(
                    user=request.user,
                    raw_input=raw,
                    job_context=job_context,
                    claude_output=tool_output,
                    confirmed_payload=confirmed,
                    outcome=AIInteraction.Outcome.CONFIRMED,
                )
                auto_completed.append(
                    {
                        "task": TaskListSerializer(task).data,
                        "completion_signal": completion_signal,
                        "confidence": confidence,
                    }
                )
                logger.info(
                    "capture.process: auto-completed task pk=%d confidence=%.2f signal=%s",
                    task.pk,
                    confidence,
                    completion_signal,
                )
                continue

            if is_voice:
                bundle = create_capture_task_bundle(
                    user=request.user,
                    task_data=task_payload,
                    serializer_context={"request": request},
                )
                task = bundle.task
                confirmed = dict(task_payload)
                _log_capture_interaction(
                    user=request.user,
                    raw_input=raw,
                    job_context=job_context,
                    claude_output=tool_output,
                    confirmed_payload=confirmed,
                    outcome=AIInteraction.Outcome.CONFIRMED,
                )
                auto_saved.append(
                    {
                        "task": TaskListSerializer(task).data,
                        "warnings": {
                            "unresolved_handles": unresolved_handles,
                            "unresolved_project": unresolved_project,
                        },
                    }
                )
                logger.info("capture.process: voice-saved task pk=%d", task.pk)
                continue

            previews.append(
                {
                    "claude_output": tool_output,
                    "task": task_payload,
                    "warnings": {
                        "unresolved_handles": unresolved_handles,
                        "unresolved_project": unresolved_project,
                    },
                }
            )

        logger.info(
            "capture.process: returning %d preview(s), %d auto-completed, %d auto-saved",
            len(previews),
            len(auto_completed),
            len(auto_saved),
        )
        response_data = {
            "previews": previews,
            "auto_completed": auto_completed,
            "auto_saved": auto_saved,
            "raw": raw,
            "job_context": job_context,
        }
        if is_voice:
            response_data["spoken_response"] = _task_spoken_response(
                saved=len(auto_saved), previews=len(previews)
            )
        return Response(response_data)


# ─── ConfirmCaptureView ───────────────────────────────────────────────────────


class ConfirmCaptureView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Capture"],
        summary="Confirm and save a capture preview",
        description="Saves the (possibly edited) task. Logs the AIInteraction diff.",
    )
    def post(self, request):
        data = request.data
        task_data = data.get("task")
        claude_output = data.get("claude_output") or {}
        raw_input = data.get("raw", "")
        job_context = data.get("job_context", "")
        outcome = data.get("outcome") or AIInteraction.Outcome.CONFIRMED

        if not task_data:
            return Response({"error": "task payload is required"}, status=400)

        try:
            bundle = create_capture_task_bundle(
                user=request.user,
                task_data=task_data,
                serializer_context={"request": request},
            )
            task = bundle.task
        except ValidationError:
            raise
        except Exception as e:
            logger.error("capture.confirm: failed to save task: %s", e, exc_info=True)
            return Response({"error": "Failed to save task. Try again."}, status=500)

        confirmed = dict(task_data)
        user_edits = _build_diff(claude_output, confirmed) if claude_output else {}
        if user_edits:
            outcome = AIInteraction.Outcome.EDITED_THEN_CONFIRMED

        logger.info(
            "capture.confirm: saved task pk=%d outcome=%s edits=%d",
            task.pk,
            outcome,
            len(user_edits),
        )

        _log_capture_interaction(
            user=request.user,
            raw_input=raw_input,
            job_context=job_context,
            claude_output=claude_output,
            confirmed_payload=confirmed,
            user_edits=user_edits,
            outcome=outcome,
        )

        return Response(TaskListSerializer(task).data, status=201)


# ─── DiscardCaptureView ───────────────────────────────────────────────────────


class DiscardCaptureView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Capture"],
        summary="Discard a capture preview",
        description="Logs the discard without saving a task.",
    )
    def post(self, request):
        data = request.data
        logger.info("capture.discard: user=%s", request.user)
        try:
            AIInteraction.objects.create(
                user=request.user,
                raw_input=data.get("raw", ""),
                context=JobContext.objects.filter(slug=data.get("job_context", "")).first(),
                claude_output=data.get("claude_output") or {},
                confirmed_payload=None,
                user_edits=None,
                outcome=AIInteraction.Outcome.DISCARDED,
            )
        except Exception as db_err:
            logger.error("capture.discard: failed to save AIInteraction: %s", db_err, exc_info=True)
        return Response({"status": "discarded"})
