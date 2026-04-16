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


# ─── Performance tracking tasks ───────────────────────────────────────────────

@shared_task(bind=True, max_retries=2, default_retry_delay=60, name='intelligence.tasks.record_task_performance')
def record_task_performance(self, task_pk: int):
    """
    Map a completed task to performance dimensions and append to progress.md.

    Called asynchronously from the on_task_completed signal so the request
    is not blocked. Uses Claude Sonnet for high-quality classification.

    Skips silently if:
    - The task's context has no performance dimensions defined.
    - The context has no notes_folder set.
    - The skill returns relevant=false.

    Log entry format (pipe-delimited, one per line under a date header):
        ### YYYY-MM-DD
        Time Block | Activity description. | Person A, Person B | Dimension A & Dimension B
    """
    import json
    from pathlib import Path

    import anthropic
    from decouple import config
    from django.core.files.storage import default_storage

    from tasks.models import Task
    from .models import PerformanceDimension

    try:
        task = (
            Task.objects
            .select_related('context', 'created_by', 'project')
            .prefetch_related('collaborators')
            .get(pk=task_pk)
        )
    except Task.DoesNotExist:
        logger.warning('record_task_performance: task pk=%d not found', task_pk)
        return

    ctx = task.context
    user = task.created_by
    if not ctx or not user:
        return

    dimensions = list(
        PerformanceDimension.objects.filter(user=user, context=ctx)
        .values('name', 'description')
    )
    if not dimensions:
        logger.debug('record_task_performance: no dimensions for ctx=%s -- skipping', ctx.slug)
        return

    from core.notes import context_prefix, write_note, read_note

    try:
        prefix = context_prefix(user, ctx)
    except ValueError as exc:
        logger.warning('record_task_performance: %s', exc)
        return

    progress_path = f'{prefix}/progress.md'
    today = date.today().isoformat()

    # Create progress.md with frontmatter if it does not exist
    if not default_storage.exists(progress_path):
        header = (
            f'---\n'
            f'title: Performance Progress\n'
            f'context: {ctx.slug}\n'
            f'type: performance\n'
            f'created: {today}\n'
            f'---\n\n'
            f'# Performance Progress\n\n'
            f'Auto-generated by ADAM. Each entry records a completed task and the '
            f'performance dimensions it evidences.\n'
            f'\n'
            f'Format: Time Block | Activity | People | Dimensions\n'
        )
        write_note(progress_path, header, overwrite=False)

    existing_progress = read_note(progress_path) or ''

    # Load skill file
    skill_path = Path(settings.MEDIA_ROOT) / 'skills' / 'performance_mapping.md'
    skill_text = skill_path.read_text(encoding='utf-8') if skill_path.exists() else ''

    # Build dimension list
    dim_lines = '\n'.join(
        f'- {d["name"]}: {d["description"]}' if d['description']
        else f'- {d["name"]}'
        for d in dimensions
    )

    # Load project context notes if the task belongs to a project
    project_context_text = ''
    if task.project_id:
        try:
            from intelligence.context_loader import load_project_context
            project_context_text = load_project_context(user, task.project) or ''
        except Exception as exc:
            logger.debug('record_task_performance: could not load project context: %s', exc)

    # Collaborator names
    collaborator_names = [
        c.full_name for c in task.collaborators.all() if c.full_name
    ]

    # Estimated / actual time
    duration_parts = []
    if task.estimated_minutes:
        duration_parts.append(f'estimated {task.estimated_minutes} min')
    if task.actual_minutes:
        duration_parts.append(f'actual {task.actual_minutes} min')
    duration_str = ', '.join(duration_parts) or 'no time recorded'

    # Build user message
    parts = [
        f'Task title: {task.title}',
        f'Description: {task.ai_description or "(none)"}',
        f'Time: {duration_str}',
        f'Collaborators: {", ".join(collaborator_names) or "none"}',
    ]
    if task.deadline:
        parts.append(f'Deadline: {task.deadline.date().isoformat()}')
    if task.project:
        parts.append(f'Project: {task.project.title}')

    parts += [
        '',
        'Performance dimensions being tracked:',
        dim_lines,
    ]

    if project_context_text:
        parts += ['', 'Project context:', project_context_text[:3000]]

    parts += [
        '',
        'Full progress.md (read this to understand the PIP requirements, dimension definitions, '
        'and current performance trajectory):',
        existing_progress,
    ]

    user_message = '\n'.join(parts)

    try:
        client = anthropic.Anthropic(api_key=str(config('ANTHROPIC_API_KEY')))
        response = client.messages.create(
            model='claude-sonnet-4-6',
            max_tokens=512,
            system=skill_text or (
                'Map the completed task to performance dimensions. '
                'Return JSON only. If the task does not clearly evidence a dimension, '
                'return {"relevant": false}.'
            ),
            messages=[{'role': 'user', 'content': user_message}],
        )
        raw_json = getattr(response.content[0], 'text', '').strip()
    except Exception as exc:
        logger.error('record_task_performance: Claude call failed for task pk=%d: %s', task_pk, exc)
        raise self.retry(exc=exc)

    # Strip accidental markdown fences
    if raw_json.startswith('```'):
        raw_json = raw_json.split('\n', 1)[-1].rsplit('```', 1)[0].strip()

    try:
        result: dict = json.loads(raw_json)
    except json.JSONDecodeError:
        logger.warning('record_task_performance: invalid JSON from Claude for task pk=%d: %s', task_pk, raw_json)
        return

    if not result.get('relevant', False):
        logger.debug('record_task_performance: not relevant for task pk=%d', task_pk)
        return

    # Build pipe-delimited log entry under a date header
    time_block = result.get('time_block', 'Core Hours')
    activity = result.get('activity', task.title)
    people = result.get('people', collaborator_names)
    matched_dims = result.get('dimensions', [])

    people_str = ', '.join(people) if people else '(self)'
    dims_str = ' & '.join(matched_dims) if matched_dims else 'General'

    entry = f'\n### {today}\n{time_block} | {activity} | {people_str} | {dims_str}\n'

    write_note(progress_path, existing_progress + entry, overwrite=True)

    logger.info(
        'record_task_performance: appended to progress.md for task pk=%d dimensions=%s',
        task_pk, matched_dims,
    )


@shared_task(bind=True, max_retries=2, default_retry_delay=300, name='intelligence.tasks.generate_weekly_performance_analysis')
def generate_weekly_performance_analysis(self):
    """
    Read progress.md entries from the past 7 days and ask Claude Sonnet to
    write a weekly analysis, then append it to progress.md.

    Entries in progress.md use the pipe-delimited format:
        ### YYYY-MM-DD
        Time Block | Activity | People | Dimensions

    The weekly analysis section uses the same format to list highlights,
    followed by a short narrative.

    Runs Sunday at 8pm EAT (5pm UTC) via Celery beat.
    """
    import re
    from datetime import timedelta

    import anthropic
    from decouple import config

    from core.models import JobContext
    from core.notes import context_prefix, write_note, read_note
    from .models import PerformanceDimension

    today = date.today()
    week_ago = today - timedelta(days=7)
    users = User.objects.filter(is_active=True)

    for user in users:
        contexts = JobContext.objects.filter(
            notes_folder__gt='',
            performance_dimensions__user=user,
        ).distinct()

        for ctx in contexts:
            try:
                prefix = context_prefix(user, ctx)
            except ValueError:
                continue

            progress_path = f'{prefix}/progress.md'
            content = read_note(progress_path)
            if not content:
                continue

            # Collect date headers and their pipe-delimited log lines from the past 7 days.
            # Format:
            #   ### YYYY-MM-DD
            #   Time Block | Activity | People | Dimensions
            date_header_re = re.compile(r'^### (\d{4}-\d{2}-\d{2})\s*$', re.MULTILINE)
            log_line_re = re.compile(
                r'^(Core Hours|End of Day|After Hours)\s*\|.+\|.+\|.+$',
                re.MULTILINE,
            )

            # Split content into blocks by date header so each log line can be
            # associated with its date.
            sections = date_header_re.split(content)
            # sections alternates: [pre-header-text, date, body, date, body, ...]
            recent_lines = []
            for i in range(1, len(sections) - 1, 2):
                entry_date_str = sections[i]
                body = sections[i + 1]
                try:
                    entry_date = date.fromisoformat(entry_date_str)
                except ValueError:
                    continue
                if week_ago <= entry_date <= today:
                    for m in log_line_re.finditer(body):
                        recent_lines.append(f'{entry_date_str} | {m.group(0)}')

            if not recent_lines:
                logger.debug('weekly_perf: no log lines in past 7 days for ctx=%s', ctx.slug)
                continue

            dimensions = list(
                PerformanceDimension.objects.filter(user=user, context=ctx)
                .values('name', 'description')
            )
            dim_summary = '\n'.join(
                f'- {d["name"]}: {d["description"]}' for d in dimensions
            )

            skill_path = Path(settings.MEDIA_ROOT) / 'skills' / 'weekly_performance_analysis.md'
            skill_text = skill_path.read_text(encoding='utf-8') if skill_path.exists() else ''

            # Load daily logs for the past 7 days as raw supporting context.
            daily_log_blocks = []
            for i in range(7):
                log_date = today - timedelta(days=i)
                log_path = f'{prefix}/daily_logs/{log_date.isoformat()}.md'
                log_content = read_note(log_path)
                if log_content:
                    daily_log_blocks.append(log_content.strip())

            user_message_parts = [
                f'Week of {week_ago.isoformat()} to {today.isoformat()}.',
                '',
                'Performance log entries this week (already classified, pipe-delimited):',
                'Date | Time Block | Activity | People | Dimensions',
            ]
            if recent_lines:
                user_message_parts += recent_lines
            else:
                user_message_parts.append('(none)')

            if daily_log_blocks:
                user_message_parts += [
                    '',
                    'Raw daily logs for the same period (use as a litmus check -- '
                    'flag anything significant here that is absent from the classified entries above):',
                ]
                user_message_parts += daily_log_blocks

            user_message_parts += [
                '',
                'Performance dimensions being tracked:',
                dim_summary,
            ]

            user_message = '\n'.join(user_message_parts)

            system_prompt = skill_text or (
                'You are a performance coach reviewing a weekly activity log. '
                'Write the analysis as described: a pipe-delimited highlight table of the '
                '3-5 strongest entries (Time Block | Activity | People | Dimensions), '
                'followed by a 3-4 sentence narrative covering strong dimensions, absent '
                'dimensions, and one concrete next-week action. '
                'Be direct. Reference actual entries. No em-dashes, no emojis. No preamble.'
            )

            try:
                client = anthropic.Anthropic(api_key=str(config('ANTHROPIC_API_KEY')))
                response = client.messages.create(
                    model='claude-opus-4-6',
                    max_tokens=1000,
                    system=system_prompt,
                    messages=[{'role': 'user', 'content': user_message}],
                )
                analysis_text = getattr(response.content[0], 'text', '').strip()
            except Exception as exc:
                logger.error('weekly_perf: Claude failed for user=%d ctx=%s: %s', user.pk, ctx.slug, exc)
                raise self.retry(exc=exc)

            section = (
                f'\n\n## Week of {week_ago.isoformat()} to {today.isoformat()}\n\n'
                f'{analysis_text}\n'
            )
            existing = read_note(progress_path) or ''
            write_note(progress_path, existing + section, overwrite=True)
            logger.info('weekly_perf: appended analysis for user=%d ctx=%s', user.pk, ctx.slug)
