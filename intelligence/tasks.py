"""
Celery tasks for the intelligence app.

generate_daily_briefing — runs once daily at 6am EAT (3am UTC).
Collects a snapshot of the user's full context and asks Claude Sonnet
to produce a focused single-paragraph summary for the War Room header.
"""

import logging
from datetime import date, datetime, timezone, timedelta
from pathlib import Path

import anthropic
from celery import shared_task
from decouple import config
from django.conf import settings
from django.contrib.auth import get_user_model

from .models import DailyBriefing

logger = logging.getLogger(__name__)

User = get_user_model()


def _load_file(path: Path) -> str:
    if path.exists():
        return path.read_text(encoding='utf-8')
    return ''


def _build_context_snapshot(user) -> dict:
    """Collect all context data for one user. Returns a plain dict."""
    from tasks.models import Task
    from calendar_app.models import CalendarEvent
    from integrations.models import GitHubPR, GitHubIssue
    from core.models import JobContext

    now = datetime.now(tz=timezone.utc)
    week_ago = now - timedelta(days=7)
    today = now.date()

    # Active tasks ordered by urgency
    active_tasks = list(
        Task.objects.filter(created_by=user)
        .exclude(status='completed')
        .order_by('deadline', 'priority')
        .values('title', 'priority', 'deadline', 'status')[:30]
    )
    # Flatten deadline to string
    for t in active_tasks:
        if t['deadline']:
            t['deadline'] = t['deadline'].isoformat()

    # Tasks completed this week
    completed_tasks = list(
        Task.objects.filter(
            created_by=user,
            status='completed',
            completed_at__gte=week_ago,
        )
        .values('title', 'completed_at', 'actual_minutes', 'priority')[:20]
    )
    for t in completed_tasks:
        if t['completed_at']:
            t['completed_at'] = t['completed_at'].isoformat()

    # Today's calendar events
    calendar_events = list(
        CalendarEvent.objects.filter(
            user=user,
            starts_at__date=today,
        )
        .values('title', 'starts_at', 'ends_at', 'attendee_count')[:10]
    )
    for e in calendar_events:
        if e['starts_at']:
            e['starts_at'] = e['starts_at'].isoformat()
        if e['ends_at']:
            e['ends_at'] = e['ends_at'].isoformat()

    # GitHub PRs and issues (recent activity)
    github_prs = list(
        GitHubPR.objects.filter(
            repo__user=user,
            last_activity_at__gte=week_ago,
        )
        .values('title', 'state', 'last_activity_at', 'ai_suggestion')[:10]
    )
    for pr in github_prs:
        if pr['last_activity_at']:
            pr['last_activity_at'] = pr['last_activity_at'].isoformat()

    github_issues = list(
        GitHubIssue.objects.filter(
            repo__user=user,
            last_activity_at__gte=week_ago,
        )
        .values('title', 'state', 'last_activity_at', 'ai_suggestion')[:10]
    )
    for issue in github_issues:
        if issue['last_activity_at']:
            issue['last_activity_at'] = issue['last_activity_at'].isoformat()

    # Job contexts
    job_contexts = list(
        JobContext.objects.filter(created_by=user).values('name', 'slug')
    )

    # Overdue count
    overdue_count = Task.objects.filter(
        created_by=user,
        status__in=['active', 'stale'],
        deadline__lt=now,
    ).count()

    return {
        'today': today.isoformat(),
        'active_tasks': active_tasks,
        'completed_this_week': completed_tasks,
        'calendar_today': calendar_events,
        'github_prs': github_prs,
        'github_issues': github_issues,
        'job_contexts': job_contexts,
        'overdue_count': overdue_count,
    }


def _build_system_prompt(user=None) -> str:
    metrics_path = Path(settings.BASE_DIR) / 'claude' / 'reference' / 'metrics-formulas.md'
    metrics_text = _load_file(metrics_path)

    skill_path = Path(settings.MEDIA_ROOT) / 'skills' / 'adhd_coach.md'
    if not skill_path.exists():
        skill_path = Path(settings.BASE_DIR) / 'claude' / 'agents' / 'skills' / 'capture.md'
    skill_text = _load_file(skill_path)

    parts = [
        "You are an executive function assistant for a software engineer with ADHD who also runs a drone company.",
        "",
        "Write the War Room morning briefing in free-form markdown.",
        "Be direct and specific — name actual task titles, @handles, times, and numbers.",
        "Never use shame language. No headers. No rigid structure — let the content dictate the layout.",
        "",
        "---",
        "",
        "FIRST LINE (required, stripped from display):",
        "STATUS: normal | heavy | critical",
        "",
        "Rules for STATUS:",
        "- critical: 5 or more overdue tasks, OR overdue tasks exceed 40% of active tasks",
        "- heavy: 2-4 overdue tasks, OR 4+ calendar events today",
        "- normal: everything else",
        "",
        "---",
        "",
        "INLINE TAGS — use sparingly, only where they add signal:",
        "",
        "[!warn]text[/warn]  — wrap a phrase in this when it is genuinely urgent or at risk of slipping",
        "                      e.g. [!warn]capture this now or it disappears into the week[/warn]",
        "                      e.g. [!warn]appears duplicated — resolve or close one[/warn]",
        "",
        "[!hint]text[/hint]  — wrap a suggestion or recommended action in this",
        "                      e.g. [!hint]use the lunch window (12:00-14:30) to close three items[/hint]",
        "                      e.g. [!hint]batch the 8 PRs into one 30-minute review block[/hint]",
        "",
        "Do not overuse. Max 1-2 warn tags and 1-2 hint tags per briefing.",
        "",
        "---",
        "",
        "STRUCTURE (flexible, but follow this loose shape):",
        "",
        "1. One sentence: the single biggest theme or blocker.",
        "2. Bullet list if there are overdue/blocked tasks — **bold the task title**, add days overdue in parens.",
        "   Flag duplicates inline: **task title** (X days overdue) — [!warn]appears duplicated[/warn]",
        "3. One sentence on what to do with the list.",
        "4. Calendar paragraph: what the day looks like, [!hint] the protected window.",
        "5. PR/pending work signal: one sentence.",
        "6. Dual-job balance: one sentence. End with a concrete instruction.",
        "",
        "Separate paragraphs with a blank line. Max 6 sentences outside the bullet list.",
    ]
    if skill_text:
        parts.append(f"\n---\nCoach context:\n{skill_text[:2000]}")
    if metrics_text:
        parts.append(f"\n---\nMetrics reference (use only if directly relevant):\n{metrics_text[:1500]}")

    # Inject project notes context if user supplied
    if user:
        notes_context = _build_notes_context(user)
        if notes_context:
            parts.append(f"\n---\nProject and task context (use to make the briefing specific):\n{notes_context}")

    return '\n'.join(parts)


def _build_notes_context(user) -> str:
    """
    Build the notes-based context block for the daily briefing.

    Part A: top 3 active projects by task count -- load project index notes.
    Part B: standalone tasks (no project) grouped by context, sorted by priority.

    Both parts are capped to avoid blowing the prompt budget.
    """
    from django.db.models import Count
    from tasks.models import Task, Project
    from intelligence.context_loader import load_project_context, MAX_CONTEXT_FILES_CHARS

    parts = []

    # Part A: project notes
    # Slice before values_list -- Django forbids chaining values_list after a slice.
    top_project_data = list(
        Task.objects
        .filter(created_by=user, status='active', project__isnull=False)
        .values('project')
        .annotate(n=Count('id'))
        .order_by('-n')[:3]
    )
    top_project_ids = [row['project'] for row in top_project_data]
    projects = (
        Project.objects
        .select_related('context')
        .filter(pk__in=top_project_ids, created_by=user)
    )
    for project in projects:
        block = load_project_context(user, project)
        if block:
            parts.append(block)

    # Part B: standalone task digest
    standalone = (
        Task.objects
        .filter(created_by=user, status='active', project__isnull=True)
        .select_related('context')
        .order_by('context__slug', 'priority')
    )
    digest_lines = ['## Standalone tasks']
    current_ctx = None
    has_standalone = False
    for task in standalone:
        has_standalone = True
        ctx_slug = task.context.slug if task.context else 'none'
        if ctx_slug != current_ctx:
            digest_lines.append(f'### {ctx_slug}')
            current_ctx = ctx_slug
        deadline_str = f' (due {task.deadline.date().isoformat()})' if task.deadline else ''
        digest_lines.append(f'- [P{task.priority}] {task.title}{deadline_str}')
    if has_standalone:
        parts.append('\n'.join(digest_lines)[:MAX_CONTEXT_FILES_CHARS])

    return '\n\n'.join(parts)


@shared_task(name='intelligence.tasks.generate_daily_briefing', bind=True, max_retries=3)
def generate_daily_briefing(self):
    """
    Daily briefing agent. Runs once at 6am EAT via Celery beat.

    For each active user:
    - Skips if a briefing for today already exists (prevents duplicates on retry).
    - Collects full context snapshot.
    - Calls Claude Sonnet for a single-paragraph summary.
    - Saves DailyBriefing.

    Retries up to 3 times with a 5-minute gap between attempts.
    """
    today = date.today()
    users = User.objects.filter(is_active=True)

    for user in users:
        if DailyBriefing.objects.filter(user=user, report_date=today).exists():
            logger.info('briefing: already exists for user=%d date=%s — skipping', user.pk, today)
            continue

        try:
            snapshot = _build_context_snapshot(user)
        except Exception as exc:
            logger.error('briefing: snapshot failed for user=%d: %s', user.pk, exc, exc_info=True)
            raise self.retry(exc=exc, countdown=300)

        user_message = (
            f"Today is {snapshot['today']}.\n\n"
            f"Active tasks ({len(snapshot['active_tasks'])}, ordered by urgency):\n"
            + '\n'.join(
                f"  - [{t['priority']}] {t['title']}"
                + (f" (due {t['deadline'][:10]})" if t['deadline'] else '')
                + (f" [{t['status']}]" if t['status'] != 'active' else '')
                for t in snapshot['active_tasks']
            )
            + f"\n\nCompleted this week: {len(snapshot['completed_this_week'])} tasks"
            + f"\nOverdue: {snapshot['overdue_count']} tasks"
        )

        if snapshot['calendar_today']:
            user_message += '\n\nCalendar today:\n' + '\n'.join(
                f"  - {e['title']} at {e['starts_at'][11:16]}"
                for e in snapshot['calendar_today']
            )

        if snapshot['github_prs'] or snapshot['github_issues']:
            open_prs = [p for p in snapshot['github_prs'] if p['state'] == 'open']
            user_message += f"\n\nGitHub: {len(open_prs)} open PRs, {len(snapshot['github_issues'])} recent issues"

        if snapshot['job_contexts']:
            user_message += '\n\nJob contexts: ' + ', '.join(
                c['name'] for c in snapshot['job_contexts']
            )

        try:
            client = anthropic.Anthropic(api_key=str(config('ANTHROPIC_API_KEY')))
            response = client.messages.create(
                model='claude-sonnet-4-6',
                max_tokens=512,
                system=_build_system_prompt(user=user),
                messages=[{'role': 'user', 'content': user_message}],
            )
            full_text = getattr(response.content[0], 'text', '') if response.content else ''
        except Exception as exc:
            logger.error('briefing: Claude call failed for user=%d: %s', user.pk, exc, exc_info=True)
            raise self.retry(exc=exc, countdown=300)

        # Extract STATUS line before saving
        status = 'normal'
        lines = full_text.strip().splitlines()
        if lines and lines[0].upper().startswith('STATUS:'):
            raw = lines[0].split(':', 1)[1].strip().lower()
            if raw in ('normal', 'heavy', 'critical'):
                status = raw
            summary = '\n'.join(lines[1:]).strip()
        else:
            summary = full_text.strip()

        DailyBriefing.objects.create(
            user=user,
            report_date=today,
            summary=summary,
            status=status,
            full_response=full_text,
            data_snapshot=snapshot,
        )
        logger.info('briefing: saved for user=%d date=%s', user.pk, today)


# ─── Daily log task ────────────────────────────────────────────────────────────

@shared_task(bind=True, max_retries=2, default_retry_delay=120, name='intelligence.tasks.generate_daily_logs')
def generate_daily_logs(self):
    """
    Write one daily_log markdown file per active user per job context.

    Runs at 23:00 EAT (20:00 UTC) so yesterday's log is on disk before the
    06:00 EAT morning briefing reads it.

    Skips contexts where no tasks were created or completed today.
    No AI calls -- pure DB query + file write.
    """
    from core.models import JobContext
    from core.notes import context_prefix, write_note
    from tasks.models import Task
    from .models import DailyLog

    today = date.today()
    users = User.objects.filter(is_active=True)

    for user in users:
        contexts = JobContext.objects.filter(notes_folder__gt='')
        for ctx in contexts:
            created = list(
                Task.objects.filter(
                    created_by=user,
                    context=ctx,
                    created_at__date=today,
                )
                .order_by('priority', 'created_at')
                .values_list('title', flat=True)
            )
            completed = list(
                Task.objects.filter(
                    created_by=user,
                    context=ctx,
                    status='completed',
                    completed_at__date=today,
                )
                .order_by('completed_at')
                .values_list('title', flat=True)
            )

            if not created and not completed:
                logger.debug('daily_logs: no activity for user=%d ctx=%s date=%s -- skipping', user.pk, ctx.slug, today)
                continue

            try:
                prefix = context_prefix(user, ctx)
            except ValueError as exc:
                logger.warning('daily_logs: %s', exc)
                continue

            rel_path = f'{prefix}/daily_logs/{today.isoformat()}.md'

            created_lines = '\n'.join(f'- [ ] {t}' for t in created) if created else '_None_'
            completed_lines = '\n'.join(f'- [x] {t}' for t in completed) if completed else '_None_'

            content = (
                f'---\n'
                f'date: {today.isoformat()}\n'
                f'context: {ctx.slug}\n'
                f'type: daily_log\n'
                f'---\n\n'
                f'## Created\n\n'
                f'{created_lines}\n\n'
                f'## Completed\n\n'
                f'{completed_lines}\n'
            )

            write_note(rel_path, content, overwrite=True)

            DailyLog.objects.update_or_create(
                user=user,
                context=ctx,
                log_date=today,
                defaults={
                    'file_path': rel_path,
                    'tasks_created': len(created),
                    'tasks_completed': len(completed),
                },
            )

            logger.info(
                'daily_logs: wrote user=%d ctx=%s date=%s created=%d completed=%d path=%s',
                user.pk, ctx.slug, today, len(created), len(completed), rel_path,
            )
