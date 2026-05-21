"""
GitHub polling service.

For each active TrackedRepo:
  - Fetches matching PRs and issues via GitHub search API
  - On first sight: calls Claude (Sonnet) to generate a better project title,
    task title, and ai_description. Falls back to the raw GitHub title if
    Claude is unavailable.
  - Creates a Project + Task per new item.
  - On subsequent polls: detects new comments via last_comment_id (GitHub
    comment IDs are monotonically increasing integers, so id > last_seen
    means "new"). Fetches the comment bodies, passes them to Claude for a
    response suggestion, and creates a follow-up Task.

All DB writes go directly through the ORM — no HTTP round-trips to Django.
"""

import logging
from dataclasses import dataclass
from typing import Any

import anthropic
from decouple import config
from django.core.cache import cache
from django.utils.timezone import now
from github import Auth, Github, GithubException

from integrations.models import GitHubIssue, GitHubPR, TrackedRepo, UserGitHubConfig
from tasks.models import Project, Task, TaskSource

logger = logging.getLogger(__name__)

# ─── Claude tool schema for enrichment ───────────────────────────────────────

_ENRICH_TOOL = {
    'name': 'enrich_github_item',
    'description': (
        'Generate enriched metadata for a GitHub PR or issue to populate a '
        'project and task in a personal productivity system.'
    ),
    'input_schema': {
        'type': 'object',
        'properties': {
            'project_title': {
                'type': 'string',
                'description': (
                    'A concise project title. Noun phrase, 3-6 words. '
                    'Should identify what body of work this PR/issue belongs to. '
                    'Example: "Multipass docs overhaul", "Auth middleware fix".'
                ),
            },
            'task_title': {
                'type': 'string',
                'description': (
                    'Task title starting with an imperative verb. Max 8 words. '
                    'Example: "Review Multipass snap docs PR", "Fix authentication middleware bug".'
                ),
            },
            'ai_description': {
                'type': 'string',
                'description': (
                    'Markdown summary of this PR/issue. Include: what it is, '
                    'why it matters, key points to address, and any context '
                    'useful when sitting down to work on it. '
                    'Use headings and bullets. Keep it under 300 words.'
                ),
            },
        },
        'required': ['project_title', 'task_title', 'ai_description'],
    },
}


# ─── Internal DTO ─────────────────────────────────────────────────────────────

@dataclass
class _GHItem:
    """Normalised representation of a PR or issue from PyGithub."""
    number: int
    title: str
    html_url: str
    state: str
    author: str
    labels: list[str]
    body: str
    comment_count: int  # total comment count, used as a quick-change signal
    created_at: Any  # datetime — used to set project start_date


def _normalise(item) -> _GHItem:
    return _GHItem(
        number=item.number,
        title=item.title,
        html_url=item.html_url,
        state=item.state,
        author=item.user.login if item.user else '',
        labels=[lbl.name for lbl in item.labels],
        body=(item.body or '')[:3000],
        comment_count=item.comments,
        created_at=item.created_at,
    )


# ─── Top-level result tracker ─────────────────────────────────────────────────

class SyncResult:
    def __init__(self):
        self.new_prs = 0
        self.new_issues = 0
        self.followup_tasks = 0
        self.errors: list[str] = []

    def __str__(self) -> str:
        parts = [
            f'{self.new_prs} new PR project(s)',
            f'{self.new_issues} new issue project(s)',
            f'{self.followup_tasks} follow-up task(s)',
        ]
        if self.errors:
            parts.append(f'{len(self.errors)} error(s)')
        return ', '.join(parts)


# ─── Entry point ──────────────────────────────────────────────────────────────

def sync_all_repos(repo_filter: str | None = None, user: Any | None = None) -> SyncResult:
    """
    Sync all active tracked repos. Called by the Celery beat task and the
    management command.

    Args:
        repo_filter: optional 'owner/repo' — only sync that repo.
        user: optional user — only sync repos owned by that user.
    """
    result = SyncResult()
    qs = TrackedRepo.objects.filter(is_active=True).select_related('user', 'context')
    if repo_filter:
        qs = qs.filter(repo_full_name=repo_filter)
    if user is not None:
        qs = qs.filter(user=user)

    for repo in qs:
        try:
            config_obj: UserGitHubConfig = repo.user.github_config
        except UserGitHubConfig.DoesNotExist:
            msg = f'No GitHub config for user {repo.user} — skipping {repo}'
            logger.warning(msg)
            result.errors.append(msg)
            continue

        token = config_obj.get_token()
        if not token:
            msg = f'No GitHub token set for {repo.user} — skipping {repo}'
            logger.warning(msg)
            result.errors.append(msg)
            continue

        try:
            _sync_repo(repo, config_obj, token, result)
        except GithubException as exc:
            msg = f'GitHub API error on {repo}: {exc}'
            logger.error(msg)
            result.errors.append(msg)
        except Exception as exc:
            msg = f'Unexpected error on {repo}: {exc}'
            logger.exception(msg)
            result.errors.append(msg)

    return result


# ─── Per-repo sync ────────────────────────────────────────────────────────────

def _sync_repo(repo: TrackedRepo, config_obj: UserGitHubConfig, token: str, result: SyncResult) -> None:
    auth = Auth.Token(token)
    gh = Github(auth=auth)
    username = config_obj.github_username

    try:
        gh_repo: Any = gh.get_repo(repo.repo_full_name)  # GHRepository — using Any to avoid PyGithub internal import issues
    except GithubException as exc:
        raise GithubException(exc.status, exc.data) from exc

    # ── PRs ────────────────────────────────────────────────────────────────
    pr_items: dict[int, _GHItem] = {}

    if repo.track_prs_by_author:
        for item in gh.search_issues(f'is:pr is:open author:{username} repo:{repo.repo_full_name}'):
            pr_items[item.number] = _normalise(item)

    for label in repo.get_pr_labels_list():
        for item in gh.search_issues(f'is:pr is:open label:{label} repo:{repo.repo_full_name}'):
            pr_items[item.number] = _normalise(item)

    if repo.track_review_requests:
        for item in gh.search_issues(f'is:pr is:open review-requested:{username} repo:{repo.repo_full_name}'):
            pr_items[item.number] = _normalise(item)

    for item in pr_items.values():
        created, followup = _process_pr(item, repo, gh_repo)
        result.new_prs += int(created)
        result.followup_tasks += int(followup)

    # ── Issues ─────────────────────────────────────────────────────────────
    issue_items: dict[int, _GHItem] = {}

    for label in repo.get_issue_labels_list():
        for item in gh.search_issues(f'is:issue is:open label:{label} repo:{repo.repo_full_name}'):
            issue_items[item.number] = _normalise(item)

    if repo.track_assigned_issues:
        for item in gh.search_issues(f'is:issue is:open assignee:{username} repo:{repo.repo_full_name}'):
            issue_items[item.number] = _normalise(item)

    for item in issue_items.values():
        created, followup = _process_issue(item, repo, gh_repo)
        result.new_issues += int(created)
        result.followup_tasks += int(followup)

    gh.close()


# ─── Comment helpers ──────────────────────────────────────────────────────────

def _get_current_max_comment_id(gh_repo: Any, number: int) -> int:  # gh_repo: GHRepository — using Any to avoid PyGithub internal import issues
    """
    Fetch all comments on a PR/issue and return the ID of the most recent one.
    Returns 0 if there are no comments.

    Called once when first recording a PR/issue so the next poll only sees
    comments posted after this snapshot — not the entire history.
    """
    try:
        comments = list(gh_repo.get_issue(number).get_comments())
        return comments[-1].id if comments else 0
    except Exception as exc:
        logger.warning('Could not fetch comments for #%d: %s', number, exc)
        return 0


def _get_new_comments(gh_repo: Any, number: int, since_id: int) -> list[dict]:  # gh_repo: GHRepository — using Any to avoid PyGithub internal import issues
    """
    Fetch comments on a PR/issue with GitHub comment ID > since_id.
    Returns a list of dicts: {author, body, id}.
    """
    try:
        comments = gh_repo.get_issue(number).get_comments()
        return [
            {'id': c.id, 'author': c.user.login if c.user else '?', 'body': c.body or ''}
            for c in comments
            if c.id > since_id
        ]
    except Exception as exc:
        logger.warning('Could not fetch new comments for #%d: %s', number, exc)
        return []


# ─── Claude calls ─────────────────────────────────────────────────────────────

def _enrich_with_claude(item: _GHItem, item_type: str) -> dict:
    """
    Call Claude Sonnet to generate a better project title, task title, and
    ai_description for a new PR or issue.

    Returns a dict with keys: project_title, task_title, ai_description.
    On any failure, falls back to the raw GitHub title.
    """
    api_key = config('ANTHROPIC_API_KEY', default='', cast=str)
    if not api_key:
        return _fallback_enrichment(item, item_type)

    prompt = (
        f'GitHub {item_type} #{item.number}: {item.title}\n\n'
        f'Author: @{item.author}\n'
        f'Labels: {", ".join(item.labels) or "none"}\n\n'
        f'Description:\n{item.body or "(no description provided)"}'
    )

    try:
        client = anthropic.Anthropic(api_key=api_key)
        message = client.messages.create(
            model='claude-sonnet-4-6',
            max_tokens=1024,
            system=(
                'You help a software engineer/CEO stay on top of their GitHub work. '
                'Given a PR or issue, extract the key information into a structured task.'
            ),
            tools=[_ENRICH_TOOL],  # type: ignore[list-item]
            messages=[{'role': 'user', 'content': prompt}],
        )
        for block in message.content:
            if getattr(block, 'type', '') == 'tool_use' and getattr(block, 'name', '') == 'enrich_github_item':
                return dict(getattr(block, 'input', {}))  # type: ignore[arg-type]
    except Exception as exc:
        logger.warning('Claude enrichment failed for %s #%d: %s', item_type, item.number, exc)

    return _fallback_enrichment(item, item_type)


def _fallback_enrichment(item: _GHItem, item_type: str) -> dict:
    verb = 'Review PR:' if item_type == 'PR' else 'Review issue:'
    return {
        'project_title': item.title[:255],
        'task_title': f'{verb} {item.title}'[:255],
        'ai_description': (
            f'**GitHub {item_type} #{item.number}**\n\n'
            f'Author: @{item.author}\n'
            f'Labels: {", ".join(item.labels) or "none"}\n\n'
            f'{item.html_url}'
            + (f'\n\n---\n\n{item.body}' if item.body else '')
        ),
    }


def _generate_suggestion(item: _GHItem, new_comments: list[dict], item_type: str) -> str:
    """
    Call Claude Sonnet to analyse new comments on a PR/issue and suggest
    a response or action plan.

    Returns the suggestion as a markdown string. Returns empty string on failure.
    """
    api_key = config('ANTHROPIC_API_KEY', default='', cast=str)
    if not api_key or not new_comments:
        return ''

    formatted_comments = '\n\n'.join(
        f'**@{c["author"]}:** {c["body"]}' for c in new_comments
    )
    prompt = (
        f'GitHub {item_type} #{item.number}: {item.title}\n\n'
        f'Original description:\n{item.body or "(none)"}\n\n'
        f'New comments since last check:\n\n{formatted_comments}\n\n'
        f'Suggest a concise response or action plan. '
        f'Be direct. Use markdown. Focus on what to do next.'
    )

    try:
        client = anthropic.Anthropic(api_key=api_key)
        message = client.messages.create(
            model='claude-sonnet-4-6',
            max_tokens=1024,
            system=(
                'You help a software engineer/CEO draft responses and action plans '
                'for GitHub PRs and issues. Be concise, direct, and practical.'
            ),
            messages=[{'role': 'user', 'content': prompt}],
        )
        text_blocks = [b for b in message.content if getattr(b, 'type', '') == 'text']
        return getattr(text_blocks[0], 'text', '') if text_blocks else ''
    except Exception as exc:
        logger.warning('Claude suggestion failed for %s #%d: %s', item_type, item.number, exc)
        return ''


# ─── PR processor ─────────────────────────────────────────────────────────────

def _process_pr(item: _GHItem, repo: TrackedRepo, gh_repo: Any) -> tuple[bool, bool]:  # gh_repo: GHRepository — using Any to avoid PyGithub internal import issues
    """Returns (new_project_created, followup_task_created)."""
    existing = GitHubPR.objects.filter(repo=repo, pr_number=item.number).first()

    if existing is None:
        enriched = _enrich_with_claude(item, 'PR')

        short_title = item.title[:80]
        project = Project.objects.create(
            title=f'PR #{item.number}: {short_title}',
            description=f'Auto-created from GitHub PR #{item.number} in {repo.repo_full_name}',
            context=repo.context,
            status='active',
            start_date=item.created_at.date() if item.created_at else None,
            created_by=repo.user,
        )
        Task.objects.create(
            title=enriched['task_title'],
            project=project,
            context=repo.context,
            source=TaskSource.GITHUB,
            ai_generated=True,
            ai_description=enriched['ai_description'],
            priority=3,
            created_by=repo.user,
        )

        # Snapshot the current max comment ID so the next poll only sees
        # comments posted after this moment.
        max_comment_id = _get_current_max_comment_id(gh_repo, item.number)

        GitHubPR.objects.create(
            repo=repo,
            pr_number=item.number,
            title=item.title,
            body=item.body,
            url=item.html_url,
            state=item.state,
            author=item.author,
            labels=item.labels,
            last_comment_id=max_comment_id,
            last_activity_at=now(),
            linked_project=project,
        )
        logger.info('Created project + task for PR %s#%s', repo, item.number)
        return True, False

    # Already tracked — check for new comments
    if item.comment_count > 0:
        new_comments = _get_new_comments(gh_repo, item.number, existing.last_comment_id)
        if new_comments:
            suggestion = _generate_suggestion(item, new_comments, 'PR')
            new_max_id = max(c['id'] for c in new_comments)

            ai_desc = (
                f'**{len(new_comments)} new comment(s)** on PR #{item.number}.\n\n'
                f'{item.html_url}'
            )
            if suggestion:
                ai_desc += f'\n\n---\n\n**Suggested response/plan:**\n\n{suggestion}'

            Task.objects.create(
                title=f'Respond to activity on: {existing.title}',
                project=existing.linked_project,
                context=repo.context,
                source=TaskSource.GITHUB,
                ai_generated=True,
                ai_description=ai_desc,
                priority=3,
                created_by=repo.user,
            )

            existing.last_comment_id = new_max_id
            existing.last_activity_at = now()
            existing.ai_suggestion = suggestion
            existing.save(update_fields=['last_comment_id', 'last_activity_at', 'ai_suggestion'])
            cache.delete(f'github_pr_comments_{existing.pk}')
            logger.info('Follow-up task for %d new comment(s) on PR %s#%s', len(new_comments), repo, item.number)
            return False, True

    return False, False


# ─── Issue processor ──────────────────────────────────────────────────────────

def _process_issue(item: _GHItem, repo: TrackedRepo, gh_repo: Any) -> tuple[bool, bool]:  # gh_repo: GHRepository — using Any to avoid PyGithub internal import issues
    """Returns (new_project_created, followup_task_created)."""
    existing = GitHubIssue.objects.filter(repo=repo, issue_number=item.number).first()

    if existing is None:
        enriched = _enrich_with_claude(item, 'issue')

        short_title = item.title[:80]
        project = Project.objects.create(
            title=f'Issue #{item.number}: {short_title}',
            description=f'Auto-created from GitHub issue #{item.number} in {repo.repo_full_name}',
            context=repo.context,
            status='active',
            start_date=item.created_at.date() if item.created_at else None,
            created_by=repo.user,
        )
        Task.objects.create(
            title=enriched['task_title'],
            project=project,
            context=repo.context,
            source=TaskSource.GITHUB,
            ai_generated=True,
            ai_description=enriched['ai_description'],
            priority=3,
            created_by=repo.user,
        )

        max_comment_id = _get_current_max_comment_id(gh_repo, item.number)

        GitHubIssue.objects.create(
            repo=repo,
            issue_number=item.number,
            title=item.title,
            body=item.body,
            url=item.html_url,
            state=item.state,
            author=item.author,
            labels=item.labels,
            last_comment_id=max_comment_id,
            last_activity_at=now(),
            linked_project=project,
        )
        logger.info('Created project + task for issue %s#%s', repo, item.number)
        return True, False

    if item.comment_count > 0:
        new_comments = _get_new_comments(gh_repo, item.number, existing.last_comment_id)
        if new_comments:
            suggestion = _generate_suggestion(item, new_comments, 'issue')
            new_max_id = max(c['id'] for c in new_comments)

            ai_desc = (
                f'**{len(new_comments)} new comment(s)** on issue #{item.number}.\n\n'
                f'{item.html_url}'
            )
            if suggestion:
                ai_desc += f'\n\n---\n\n**Suggested response/plan:**\n\n{suggestion}'

            Task.objects.create(
                title=f'Respond to activity on: {existing.title}',
                project=existing.linked_project,
                context=repo.context,
                source=TaskSource.GITHUB,
                ai_generated=True,
                ai_description=ai_desc,
                priority=3,
                created_by=repo.user,
            )

            existing.last_comment_id = new_max_id
            existing.last_activity_at = now()
            existing.ai_suggestion = suggestion
            existing.save(update_fields=['last_comment_id', 'last_activity_at', 'ai_suggestion'])
            cache.delete(f'github_issue_comments_{existing.pk}')
            logger.info('Follow-up task for %d new comment(s) on issue %s#%s', len(new_comments), repo, item.number)
            return False, True

    return False, False
