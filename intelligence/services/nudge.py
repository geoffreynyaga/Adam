import hashlib
import logging
from datetime import timedelta

import anthropic
from decouple import config
from django.utils import timezone

from tasks.models import NudgeUrgencyState, TaskNudge, TaskStatus

logger = logging.getLogger(__name__)

SHAME_PHRASES = ["you failed", "you missed", "you didn't", "you forgot", "you ignored"]

PRIORITY_LABELS = {
    1: "P1 Einstein Emergency",
    2: "P2 Professor Problem",
    3: "P3 Masters Grind",
    4: "P4 Undergrad Urgency",
    5: "P5 Kindergarten Concern",
}

SHIRT_SIZES = {
    (1, 30): "S",
    (31, 60): "M",
    (61, 90): "L",
    (91, 120): "XL",
}


def _shirt_size(minutes: int | None) -> str:
    if not minutes:
        return "unknown"
    for (lo, hi), label in SHIRT_SIZES.items():
        if lo <= minutes <= hi:
            return label
    return "XL" if minutes > 120 else "XS"


def get_urgency_state(task) -> NudgeUrgencyState:
    if not task.deadline:
        return NudgeUrgencyState.NORMAL
    now = timezone.now()
    deadline = task.deadline
    if hasattr(deadline, "date"):
        delta = (deadline.date() - now.date()).days
    else:
        delta = (deadline - now.date()).days

    if delta < 0:
        return NudgeUrgencyState.OVERDUE
    if delta == 0:
        return NudgeUrgencyState.DUE_TODAY
    if delta == 1:
        return NudgeUrgencyState.DUE_TOMORROW
    if delta <= 7:
        return NudgeUrgencyState.UPCOMING
    return NudgeUrgencyState.NORMAL


def compute_input_hash(task, urgency_state: NudgeUrgencyState) -> str:
    project = getattr(task, "project", None)
    parts = [
        task.title or "",
        getattr(task, "ai_description", "") or "",
        getattr(project, "title", "") or "",
        getattr(project, "description", "") or "",
        str(task.deadline) if task.deadline else "",
        task.status or "",
        str(task.priority) if task.priority else "",
        str(getattr(task, "is_boss_of_day", False)),
        str(getattr(task, "estimated_minutes", "") or ""),
        urgency_state.value,
    ]
    return hashlib.sha256("|".join(parts).encode()).hexdigest()


def _build_prompt(task, urgency_state: NudgeUrgencyState, existing_body: str) -> str:
    project = getattr(task, "project", None)
    priority_label = (
        PRIORITY_LABELS.get(task.priority, f"P{task.priority}") if task.priority else "unset"
    )
    deadline_str = str(task.deadline) if task.deadline else "no deadline"
    estimated = getattr(task, "estimated_minutes", None)
    shirt = _shirt_size(estimated)
    boss_flag = (
        "YES — this is the boss of the day" if getattr(task, "is_boss_of_day", False) else "no"
    )

    return f"""You are ADAM, an AI productivity companion for a single user with ADHD.
Write a short nudge comment for a task. Rules:
- Max 200 characters
- Warm, caring, slightly playful — never shaming
- Never use: "you failed", "you missed", "you didn't", "you forgot", "you ignored"
- If urgency is high (overdue/due_today), be gently urgent but not panicky
- One sentence or two very short ones
- No emojis

Task title: {task.title}
Task description: {getattr(task, 'ai_description', '') or 'none'}
Project: {getattr(project, 'title', 'none')} — {getattr(project, 'description', '') or 'no description'}
Deadline: {deadline_str}
Status: {task.status}
Priority: {priority_label}
Boss of day: {boss_flag}
Estimated time: {estimated} min ({shirt} shirt)
Urgency state: {urgency_state.value}
Existing nudge (empty = generate fresh): {existing_body or ''}

Respond with ONLY the nudge text. No quotes, no labels, no explanation."""


def generate_nudge_for_task(task, force: bool = False) -> TaskNudge | None:
    if task.status == TaskStatus.COMPLETED:
        return None

    urgency_state = get_urgency_state(task)
    input_hash = compute_input_hash(task, urgency_state)

    import contextlib

    existing: TaskNudge | None = None
    with contextlib.suppress(TaskNudge.DoesNotExist):
        existing = task.nudge

    if (
        not force
        and existing
        and existing.input_hash == input_hash
        and (timezone.now() - existing.last_checked_at) < timedelta(hours=24)
    ):
        return existing

    existing_body = existing.body if existing else ""

    try:
        client = anthropic.Anthropic(api_key=str(config("ANTHROPIC_API_KEY")))
        response = client.messages.create(
            model="claude-haiku-4-5",
            max_tokens=100,
            messages=[
                {"role": "user", "content": _build_prompt(task, urgency_state, existing_body)}
            ],
        )
        body = response.content[0].text.strip()
    except Exception:
        logger.exception("Nudge generation failed for task %s", task.pk)
        return None

    if len(body) > 200:
        body = body[:197] + "..."

    lower = body.lower()
    for phrase in SHAME_PHRASES:
        if phrase in lower:
            logger.warning("Nudge contained shame phrase for task %s, skipping", task.pk)
            return None

    if existing:
        existing.body = body
        existing.urgency_state = urgency_state
        existing.input_hash = input_hash
        existing.model_used = "claude-haiku-4-5"
        existing.save(
            update_fields=["body", "urgency_state", "input_hash", "model_used", "last_checked_at"]
        )
        return existing

    return TaskNudge.objects.create(
        task=task,
        body=body,
        urgency_state=urgency_state,
        input_hash=input_hash,
        model_used="claude-haiku-4-5",
    )
