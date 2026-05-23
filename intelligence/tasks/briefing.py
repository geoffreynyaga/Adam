"""
intelligence/tasks/briefing.py

Daily War Room briefing task.
Runs once at 6am EAT (3am UTC) via Celery beat.
"""

import logging
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import anthropic
from celery import shared_task
from decouple import config
from django.conf import settings
from django.contrib.auth import get_user_model

from ..models import DailyBriefing

logger = logging.getLogger(__name__)
User = get_user_model()


def _load_file(path: Path) -> str:
    if path.exists():
        return path.read_text(encoding="utf-8")
    return ""


def _build_mood_context(user, today) -> dict:
    """Load today's mood, focus, and distraction data for the briefing."""
    from focus.models import FocusSession
    from mood.models import Mood

    moods = list(
        Mood.objects.filter(user=user, captured_at__date=today)
        .values("score", "energy", "labels", "role", "source_kind")
        .order_by("captured_at")
    )

    sessions = list(
        FocusSession.objects.filter(user=user, started_at__date=today)
        .select_related("task", "meeting")
        .prefetch_related("distractions")
        .order_by("started_at")
    )

    focus_sessions = []
    distraction_timeline = []
    meetings_attended = []
    time_estimation_accuracy = []

    for s in sessions:
        label = s.task.title if s.task_id else (s.meeting.title if s.meeting_id else "free session")
        focus_sessions.append(
            {
                "label": label,
                "kind": s.kind,
                "planned_minutes": s.planned_minutes,
                "actual_minutes": round(s.elapsed_seconds / 60, 1),
                "status": s.status,
            }
        )

        distractions = [{"type": d.type, "at_seconds": d.at_seconds} for d in s.distractions.all()]
        if distractions:
            distraction_timeline.append({"session": label, "distractions": distractions})

        if s.kind == FocusSession.Kind.MEETING:
            entry = {"title": label, "actual_minutes": round(s.elapsed_seconds / 60, 1)}
            post_mood = Mood.objects.filter(focus_session=s, role="post").first()
            if post_mood:
                entry["post_mood"] = {
                    "score": post_mood.score,
                    "energy": post_mood.energy,
                    "labels": post_mood.labels,
                }
            meetings_attended.append(entry)

        if (
            s.kind == FocusSession.Kind.TASK
            and s.status in (FocusSession.Status.COMPLETED, FocusSession.Status.ENDED_EARLY)
            and s.task_id
            and getattr(s.task, "estimated_minutes", None)
        ):
            ratio = (s.elapsed_seconds / 60) / s.task.estimated_minutes
            time_estimation_accuracy.append({"task": label, "ratio": round(ratio, 2)})

    return {
        "moods": moods,
        "focus_sessions": focus_sessions,
        "distraction_timeline": distraction_timeline,
        "meetings_attended": meetings_attended,
        "time_estimation_accuracy": time_estimation_accuracy,
    }


def _build_context_snapshot(user) -> dict:
    """Collect all context data for one user. Returns a plain dict."""
    from calendar_app.models import Meeting
    from core.models import JobContext
    from integrations.models import GitHubIssue, GitHubPR
    from tasks.models import Task

    now = datetime.now(tz=UTC)
    week_ago = now - timedelta(days=7)
    today = now.date()

    active_tasks = list(
        Task.objects.filter(created_by=user)
        .exclude(status="completed")
        .order_by("deadline", "priority")
        .values("title", "priority", "deadline", "status")[:30]
    )
    for t in active_tasks:
        if t["deadline"]:
            t["deadline"] = t["deadline"].isoformat()

    completed_tasks = list(
        Task.objects.filter(
            created_by=user,
            status="completed",
            completed_at__gte=week_ago,
        ).values("title", "completed_at", "actual_minutes", "priority")[:20]
    )
    for t in completed_tasks:
        if t["completed_at"]:
            t["completed_at"] = t["completed_at"].isoformat()

    calendar_events = list(
        Meeting.objects.filter(user=user, starts_at__date=today).values(
            "title", "starts_at", "ends_at", "attendees_json"
        )[:10]
    )
    for e in calendar_events:
        if e["starts_at"]:
            e["starts_at"] = e["starts_at"].isoformat()
        if e["ends_at"]:
            e["ends_at"] = e["ends_at"].isoformat()
        e["attendee_count"] = len(e.pop("attendees_json", []) or [])

    github_prs = list(
        GitHubPR.objects.filter(repo__user=user, last_activity_at__gte=week_ago).values(
            "title", "state", "last_activity_at", "ai_suggestion"
        )[:10]
    )
    for pr in github_prs:
        if pr["last_activity_at"]:
            pr["last_activity_at"] = pr["last_activity_at"].isoformat()

    github_issues = list(
        GitHubIssue.objects.filter(repo__user=user, last_activity_at__gte=week_ago).values(
            "title", "state", "last_activity_at", "ai_suggestion"
        )[:10]
    )
    for issue in github_issues:
        if issue["last_activity_at"]:
            issue["last_activity_at"] = issue["last_activity_at"].isoformat()

    job_contexts = list(JobContext.objects.filter(created_by=user).values("name", "slug"))

    overdue_count = Task.objects.filter(
        created_by=user,
        status__in=["active", "stale"],
        deadline__lt=now,
    ).count()

    # Meetings that have been documented (notes saved) in the last 30 days
    documented_meetings_count = Meeting.objects.filter(
        user=user,
        notes_saved_at__isnull=False,
        starts_at__gte=now - timedelta(days=30),
    ).count()

    mood_context = _build_mood_context(user, today)

    return {
        "today": today.isoformat(),
        "active_tasks": active_tasks,
        "completed_this_week": completed_tasks,
        "calendar_today": calendar_events,
        "github_prs": github_prs,
        "github_issues": github_issues,
        "job_contexts": job_contexts,
        "overdue_count": overdue_count,
        "documented_meetings_30d": documented_meetings_count,
        **mood_context,
    }


def _build_notes_context(user) -> str:
    """
    Build the notes-based context block for the daily briefing.

    Part A: top 3 active projects by task count -- load project index notes.
    Part B: standalone tasks grouped by context, sorted by priority.
    """
    from django.db.models import Count

    from intelligence.context_loader import MAX_CONTEXT_FILES_CHARS, load_project_context
    from tasks.models import Project, Task

    parts = []

    top_project_data = list(
        Task.objects.filter(created_by=user, status="active", project__isnull=False)
        .values("project")
        .annotate(n=Count("id"))
        .order_by("-n")[:3]
    )
    top_project_ids = [row["project"] for row in top_project_data]
    projects = Project.objects.select_related("context").filter(
        pk__in=top_project_ids, created_by=user
    )
    for project in projects:
        block = load_project_context(user, project)
        if block:
            parts.append(block)

    standalone = (
        Task.objects.filter(created_by=user, status="active", project__isnull=True)
        .select_related("context")
        .order_by("context__slug", "priority")
    )
    digest_lines = ["## Standalone tasks"]
    current_ctx = None
    has_standalone = False
    for task in standalone:
        has_standalone = True
        ctx_slug = task.context.slug if task.context else "none"
        if ctx_slug != current_ctx:
            digest_lines.append(f"### {ctx_slug}")
            current_ctx = ctx_slug
        deadline_str = f" (due {task.deadline.date().isoformat()})" if task.deadline else ""
        digest_lines.append(f"- [P{task.priority}] {task.title}{deadline_str}")
    if has_standalone:
        parts.append("\n".join(digest_lines)[:MAX_CONTEXT_FILES_CHARS])

    return "\n\n".join(parts)


def _build_system_prompt(user=None) -> str:
    from core.notes import load_skill

    parts = [load_skill("daily_briefing")]

    adhd_coach = load_skill("adhd_coach")
    if adhd_coach:
        parts.append(f"\n---\nCoach context:\n{adhd_coach[:2000]}")

    metrics_text = _load_file(
        Path(settings.BASE_DIR) / "claude" / "reference" / "metrics-formulas.md"
    )
    if metrics_text:
        parts.append(
            f"\n---\nMetrics reference (use only if directly relevant):\n{metrics_text[:1500]}"
        )

    if user:
        notes_context = _build_notes_context(user)
        if notes_context:
            parts.append(
                f"\n---\nProject and task context (use to make the briefing specific):\n{notes_context}"
            )

    return "\n".join(parts)


@shared_task(name="intelligence.tasks.generate_daily_briefing", bind=True, max_retries=3)
def generate_daily_briefing(self):
    """
    Daily briefing agent. Runs once at 6am EAT via Celery beat.

    For each active user:
    - Skips if a briefing for today already exists (prevents duplicates on retry).
    - Collects full context snapshot.
    - Calls Claude Sonnet for a focused summary.
    - Saves DailyBriefing.
    """
    today = date.today()
    users = User.objects.filter(is_active=True)

    for user in users:
        if DailyBriefing.objects.filter(user=user, report_date=today).exists():
            logger.info("briefing: already exists for user=%d date=%s -- skipping", user.pk, today)
            continue

        try:
            snapshot = _build_context_snapshot(user)
        except Exception as exc:
            logger.error("briefing: snapshot failed for user=%d: %s", user.pk, exc, exc_info=True)
            raise self.retry(exc=exc, countdown=300) from exc

        user_message = (
            f"Today is {snapshot['today']}.\n\n"
            f"Active tasks ({len(snapshot['active_tasks'])}, ordered by urgency):\n"
            + "\n".join(
                f"  - [{t['priority']}] {t['title']}"
                + (f" (due {t['deadline'][:10]})" if t["deadline"] else "")
                + (f" [{t['status']}]" if t["status"] != "active" else "")
                for t in snapshot["active_tasks"]
            )
            + f"\n\nCompleted this week: {len(snapshot['completed_this_week'])} tasks"
            + f"\nOverdue: {snapshot['overdue_count']} tasks"
        )

        if snapshot["calendar_today"]:
            user_message += "\n\nCalendar today:\n" + "\n".join(
                f"  - {e['title']} at {e['starts_at'][11:16]}" for e in snapshot["calendar_today"]
            )

        if snapshot["github_prs"] or snapshot["github_issues"]:
            open_prs = [p for p in snapshot["github_prs"] if p["state"] == "open"]
            user_message += f"\n\nGitHub: {len(open_prs)} open PRs, {len(snapshot['github_issues'])} recent issues"

        if snapshot["job_contexts"]:
            user_message += "\n\nJob contexts: " + ", ".join(
                c["name"] for c in snapshot["job_contexts"]
            )

        import json as _json

        if snapshot.get("moods"):
            user_message += "\n\nMoods today:\n" + _json.dumps(snapshot["moods"], default=str)
        if snapshot.get("focus_sessions"):
            user_message += "\n\nFocus sessions today:\n" + _json.dumps(
                snapshot["focus_sessions"], default=str
            )
        if snapshot.get("distraction_timeline"):
            user_message += "\n\nDistraction timeline:\n" + _json.dumps(
                snapshot["distraction_timeline"], default=str
            )
        if snapshot.get("meetings_attended"):
            user_message += "\n\nMeetings attended:\n" + _json.dumps(
                snapshot["meetings_attended"], default=str
            )
        if snapshot.get("time_estimation_accuracy"):
            user_message += "\n\nTime estimation accuracy:\n" + _json.dumps(
                snapshot["time_estimation_accuracy"], default=str
            )

        try:
            client = anthropic.Anthropic(api_key=str(config("ANTHROPIC_API_KEY")))
            response = client.messages.create(
                model="claude-sonnet-4-6",
                max_tokens=800,
                system=_build_system_prompt(user=user),
                messages=[{"role": "user", "content": user_message}],
            )
            full_text = getattr(response.content[0], "text", "") if response.content else ""
        except Exception as exc:
            logger.error(
                "briefing: Claude call failed for user=%d: %s", user.pk, exc, exc_info=True
            )
            raise self.retry(exc=exc, countdown=300) from exc

        status = "normal"
        mood_summary = ""
        lines = full_text.strip().splitlines()
        remaining = lines[:]

        if remaining and remaining[0].upper().startswith("STATUS:"):
            raw = remaining.pop(0).split(":", 1)[1].strip().lower()
            if raw in ("normal", "heavy", "critical"):
                status = raw

        if remaining and remaining[0].upper().startswith("MOOD_SUMMARY:"):
            mood_summary = remaining.pop(0).split(":", 1)[1].strip()

        summary = "\n".join(remaining).strip()

        DailyBriefing.objects.create(
            user=user,
            report_date=today,
            summary=summary,
            mood_summary=mood_summary,
            status=status,
            full_response=full_text,
            data_snapshot=snapshot,
        )
        logger.info("briefing: saved for user=%d date=%s", user.pk, today)
