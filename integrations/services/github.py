"""
GitHub polling service.

For each active TrackedRepo:
  - Fetches matching PRs and issues via GitHub search API
  - On first sight: records a GitHubPR/GitHubIssue snapshot only. Projects are
    now created manually in the UI, not automatically by the polling service.
  - On subsequent polls: detects new comments via last_comment_id (GitHub
    comment IDs are monotonically increasing integers, so id > last_seen
    means "new"). Fetches the comment bodies, passes them to Claude for a
    response suggestion, and creates a follow-up Task.

All DB writes go directly through the ORM — no HTTP round-trips to Django.
"""

import logging
from dataclasses import dataclass
from datetime import datetime, time
from typing import Any

import anthropic
from decouple import config
from django.core.cache import cache
from django.utils import timezone
from django.utils.timezone import now
from github import Auth, Github, GithubException

from integrations.models import GitHubIssue, GitHubPR, TrackedRepo, UserGitHubConfig
from integrations.services.github_related import TERMINAL_TASK_NOTE, related_task_queryset
from tasks.models import Task, TaskSource, TaskStatus

logger = logging.getLogger(__name__)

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
        author=item.user.login if item.user else "",
        labels=[lbl.name for lbl in item.labels],
        body=(item.body or "")[:3000],
        comment_count=item.comments,
        created_at=item.created_at,
    )


# ─── Top-level result tracker ─────────────────────────────────────────────────


class SyncResult:
    def __init__(self):
        self.new_prs = 0
        self.new_issues = 0
        self.followup_tasks = 0
        self.terminal_items = 0
        self.escalated_tasks = 0
        self.errors: list[str] = []

    def __str__(self) -> str:
        parts = [
            f"{self.new_prs} new PR(s)",
            f"{self.new_issues} new issue(s)",
            f"{self.followup_tasks} follow-up task(s)",
            f"{self.terminal_items} closed/merged item(s)",
            f"{self.escalated_tasks} escalated task(s)",
        ]
        if self.errors:
            parts.append(f"{len(self.errors)} error(s)")
        return ", ".join(parts)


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
    qs = TrackedRepo.objects.filter(is_active=True).select_related("user", "context")
    if repo_filter:
        qs = qs.filter(repo_full_name=repo_filter)
    if user is not None:
        qs = qs.filter(user=user)

    for repo in qs:
        try:
            config_obj: UserGitHubConfig = repo.user.github_config
        except UserGitHubConfig.DoesNotExist:
            msg = f"No GitHub config for user {repo.user} — skipping {repo}"
            logger.warning(msg)
            result.errors.append(msg)
            continue

        token = config_obj.get_token()
        if not token:
            msg = f"No GitHub token set for {repo.user} — skipping {repo}"
            logger.warning(msg)
            result.errors.append(msg)
            continue

        try:
            _sync_repo(repo, config_obj, token, result)
        except GithubException as exc:
            msg = f"GitHub API error on {repo}: {exc}"
            logger.error(msg)
            result.errors.append(msg)
        except Exception as exc:
            msg = f"Unexpected error on {repo}: {exc}"
            logger.exception(msg)
            result.errors.append(msg)

    return result


# ─── Per-repo sync ────────────────────────────────────────────────────────────


def _sync_repo(
    repo: TrackedRepo, config_obj: UserGitHubConfig, token: str, result: SyncResult
) -> None:
    auth = Auth.Token(token)
    gh = Github(auth=auth)
    username = config_obj.github_username

    try:
        gh_repo: Any = gh.get_repo(
            repo.repo_full_name
        )  # GHRepository — using Any to avoid PyGithub internal import issues
    except GithubException as exc:
        raise GithubException(exc.status, exc.data) from exc

    # ── PRs ────────────────────────────────────────────────────────────────
    pr_items: dict[int, _GHItem] = {}

    if repo.track_prs_by_author:
        for item in gh.search_issues(f"is:pr is:open author:{username} repo:{repo.repo_full_name}"):
            pr_items[item.number] = _normalise(item)

    for label in repo.get_pr_labels_list():
        for item in gh.search_issues(f"is:pr is:open label:{label} repo:{repo.repo_full_name}"):
            pr_items[item.number] = _normalise(item)

    if repo.track_review_requests:
        for item in gh.search_issues(
            f"is:pr is:open review-requested:{username} repo:{repo.repo_full_name}"
        ):
            pr_items[item.number] = _normalise(item)

    for item in pr_items.values():
        created, followup = _process_pr(item, repo, gh_repo)
        result.new_prs += int(created)
        result.followup_tasks += int(followup)
    _refresh_open_prs(repo, gh_repo, set(pr_items), result)

    # ── Issues ─────────────────────────────────────────────────────────────
    issue_items: dict[int, _GHItem] = {}

    for label in repo.get_issue_labels_list():
        for item in gh.search_issues(f"is:issue is:open label:{label} repo:{repo.repo_full_name}"):
            issue_items[item.number] = _normalise(item)

    if repo.track_assigned_issues:
        for item in gh.search_issues(
            f"is:issue is:open assignee:{username} repo:{repo.repo_full_name}"
        ):
            issue_items[item.number] = _normalise(item)

    for item in issue_items.values():
        created, followup = _process_issue(item, repo, gh_repo)
        result.new_issues += int(created)
        result.followup_tasks += int(followup)
    _refresh_open_issues(repo, gh_repo, set(issue_items), result)

    gh.close()


def _end_of_today():
    return timezone.make_aware(datetime.combine(timezone.localdate(), time.max))


def _append_terminal_note(task: Task, *, item_label: str) -> str:
    note = f"**GitHub state changed:** {item_label} is closed or merged. {TERMINAL_TASK_NOTE}"
    if note in (task.ai_description or ""):
        return task.ai_description
    body = task.ai_description or ""
    return f"{body.rstrip()}\n\n---\n\n{note}" if body.strip() else note


def _escalate_terminal_related_tasks(obj, *, item_type: str) -> int:
    tasks = list(
        related_task_queryset(obj, item_type=item_type)
        .filter(status=TaskStatus.ACTIVE)
        .order_by("priority", "-created_at")
    )
    if not tasks:
        return 0

    item_label = f"PR #{obj.pr_number}" if item_type == "pr" else f"issue #{obj.issue_number}"
    due = _end_of_today()
    escalated = 0

    for idx, task in enumerate(tasks):
        task.priority = 1
        task.deadline = due
        task.ai_description = _append_terminal_note(task, item_label=item_label)
        task.is_boss_of_day = idx == 0
        task.save(
            update_fields=[
                "priority",
                "deadline",
                "ai_description",
                "is_boss_of_day",
            ]
        )
        escalated += 1

    return escalated


def _refresh_open_prs(
    repo: TrackedRepo, gh_repo: Any, seen_open_numbers: set[int], result: SyncResult
) -> None:
    open_prs = GitHubPR.objects.filter(repo=repo, state="open")

    for pr in open_prs:
        try:
            gh_pr = gh_repo.get_pull(pr.pr_number)
        except GithubException as exc:
            logger.warning("Could not refresh PR %s#%s: %s", repo, pr.pr_number, exc)
            continue

        old_terminal = pr.state != "open" or pr.is_merged
        is_merged = bool(getattr(gh_pr, "merged", False))
        pr.state = gh_pr.state
        pr.matches_tracking = (
            pr.pr_number in seen_open_numbers and gh_pr.state == "open" and not is_merged
        )
        pr.is_merged = is_merged
        pr.closed_at = getattr(gh_pr, "closed_at", None)
        pr.merged_at = getattr(gh_pr, "merged_at", None)
        pr.title = gh_pr.title or pr.title
        pr.body = (gh_pr.body or "")[:3000]
        pr.url = gh_pr.html_url or pr.url
        pr.author = gh_pr.user.login if gh_pr.user else pr.author
        pr.labels = [lbl.name for lbl in gh_pr.labels]
        pr.last_activity_at = now()
        pr.save(
            update_fields=[
                "state",
                "matches_tracking",
                "is_merged",
                "closed_at",
                "merged_at",
                "title",
                "body",
                "url",
                "author",
                "labels",
                "last_activity_at",
            ]
        )

        is_terminal = pr.state != "open" or pr.is_merged
        if is_terminal and not old_terminal:
            result.terminal_items += 1
            result.escalated_tasks += _escalate_terminal_related_tasks(pr, item_type="pr")


def _refresh_open_issues(
    repo: TrackedRepo, gh_repo: Any, seen_open_numbers: set[int], result: SyncResult
) -> None:
    open_issues = GitHubIssue.objects.filter(repo=repo, state="open")

    for issue in open_issues:
        try:
            gh_issue = gh_repo.get_issue(issue.issue_number)
        except GithubException as exc:
            logger.warning("Could not refresh issue %s#%s: %s", repo, issue.issue_number, exc)
            continue

        old_terminal = issue.state != "open"
        issue.state = gh_issue.state
        issue.matches_tracking = (
            issue.issue_number in seen_open_numbers and gh_issue.state == "open"
        )
        issue.closed_at = getattr(gh_issue, "closed_at", None)
        issue.title = gh_issue.title or issue.title
        issue.body = (gh_issue.body or "")[:3000]
        issue.url = gh_issue.html_url or issue.url
        issue.author = gh_issue.user.login if gh_issue.user else issue.author
        issue.labels = [lbl.name for lbl in gh_issue.labels]
        issue.last_activity_at = now()
        issue.save(
            update_fields=[
                "state",
                "matches_tracking",
                "closed_at",
                "title",
                "body",
                "url",
                "author",
                "labels",
                "last_activity_at",
            ]
        )

        if issue.state != "open" and not old_terminal:
            result.terminal_items += 1
            result.escalated_tasks += _escalate_terminal_related_tasks(issue, item_type="issue")


# ─── Comment helpers ──────────────────────────────────────────────────────────


def _get_current_max_comment_id(
    gh_repo: Any, number: int
) -> int:  # gh_repo: GHRepository — using Any to avoid PyGithub internal import issues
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
        logger.warning("Could not fetch comments for #%d: %s", number, exc)
        return 0


def _get_new_comments(
    gh_repo: Any, number: int, since_id: int
) -> list[dict]:  # gh_repo: GHRepository — using Any to avoid PyGithub internal import issues
    """
    Fetch comments on a PR/issue with GitHub comment ID > since_id.
    Returns a list of dicts: {author, body, id}.
    """
    try:
        comments = gh_repo.get_issue(number).get_comments()
        return [
            {"id": c.id, "author": c.user.login if c.user else "?", "body": c.body or ""}
            for c in comments
            if c.id > since_id
        ]
    except Exception as exc:
        logger.warning("Could not fetch new comments for #%d: %s", number, exc)
        return []


# ─── Claude calls ─────────────────────────────────────────────────────────────


def _generate_suggestion(item: _GHItem, new_comments: list[dict], item_type: str) -> str:
    """
    Call Claude Sonnet to analyse new comments on a PR/issue and suggest
    a response or action plan.

    Returns the suggestion as a markdown string. Returns empty string on failure.
    """
    api_key = config("ANTHROPIC_API_KEY", default="", cast=str)
    if not api_key or not new_comments:
        return ""

    formatted_comments = "\n\n".join(f'**@{c["author"]}:** {c["body"]}' for c in new_comments)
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
            model="claude-sonnet-4-6",
            max_tokens=1024,
            system=(
                "You help a software engineer/CEO draft responses and action plans "
                "for GitHub PRs and issues. Be concise, direct, and practical."
            ),
            messages=[{"role": "user", "content": prompt}],
        )
        text_blocks = [b for b in message.content if getattr(b, "type", "") == "text"]
        return getattr(text_blocks[0], "text", "") if text_blocks else ""
    except Exception as exc:
        logger.warning("Claude suggestion failed for %s #%d: %s", item_type, item.number, exc)
        return ""


# ─── PR processor ─────────────────────────────────────────────────────────────


def _process_pr(
    item: _GHItem, repo: TrackedRepo, gh_repo: Any
) -> tuple[
    bool, bool
]:  # gh_repo: GHRepository — using Any to avoid PyGithub internal import issues
    """Returns (new_item_recorded, followup_task_created)."""
    existing = GitHubPR.objects.filter(repo=repo, pr_number=item.number).first()

    if existing is None:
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
        )
        logger.info("Recorded GitHub PR %s#%s without auto-creating a project", repo, item.number)
        return True, False

    existing.title = item.title
    existing.body = item.body
    existing.url = item.html_url
    existing.state = item.state
    existing.matches_tracking = True
    existing.is_merged = False
    existing.closed_at = None
    existing.merged_at = None
    existing.author = item.author
    existing.labels = item.labels
    existing.save(
        update_fields=[
            "title",
            "body",
            "url",
            "state",
            "matches_tracking",
            "is_merged",
            "closed_at",
            "merged_at",
            "author",
            "labels",
        ]
    )

    # Already tracked — check for new comments
    if item.comment_count > 0:
        new_comments = _get_new_comments(gh_repo, item.number, existing.last_comment_id)
        if new_comments:
            suggestion = _generate_suggestion(item, new_comments, "PR")
            new_max_id = max(c["id"] for c in new_comments)

            ai_desc = (
                f"**{len(new_comments)} new comment(s)** on PR #{item.number}.\n\n"
                f"{item.html_url}"
            )
            if suggestion:
                ai_desc += f"\n\n---\n\n**Suggested response/plan:**\n\n{suggestion}"

            Task.objects.create(
                title=f"Respond to activity on: {existing.title}",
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
            existing.save(update_fields=["last_comment_id", "last_activity_at", "ai_suggestion"])
            cache.delete(f"github_pr_comments_{existing.pk}")
            logger.info(
                "Follow-up task for %d new comment(s) on PR %s#%s",
                len(new_comments),
                repo,
                item.number,
            )
            return False, True

    return False, False


# ─── Issue processor ──────────────────────────────────────────────────────────


def _process_issue(
    item: _GHItem, repo: TrackedRepo, gh_repo: Any
) -> tuple[
    bool, bool
]:  # gh_repo: GHRepository — using Any to avoid PyGithub internal import issues
    """Returns (new_item_recorded, followup_task_created)."""
    existing = GitHubIssue.objects.filter(repo=repo, issue_number=item.number).first()

    if existing is None:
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
        )
        logger.info(
            "Recorded GitHub issue %s#%s without auto-creating a project", repo, item.number
        )
        return True, False

    existing.title = item.title
    existing.body = item.body
    existing.url = item.html_url
    existing.state = item.state
    existing.matches_tracking = True
    existing.closed_at = None
    existing.author = item.author
    existing.labels = item.labels
    existing.save(
        update_fields=[
            "title",
            "body",
            "url",
            "state",
            "matches_tracking",
            "closed_at",
            "author",
            "labels",
        ]
    )

    if item.comment_count > 0:
        new_comments = _get_new_comments(gh_repo, item.number, existing.last_comment_id)
        if new_comments:
            suggestion = _generate_suggestion(item, new_comments, "issue")
            new_max_id = max(c["id"] for c in new_comments)

            ai_desc = (
                f"**{len(new_comments)} new comment(s)** on issue #{item.number}.\n\n"
                f"{item.html_url}"
            )
            if suggestion:
                ai_desc += f"\n\n---\n\n**Suggested response/plan:**\n\n{suggestion}"

            Task.objects.create(
                title=f"Respond to activity on: {existing.title}",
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
            existing.save(update_fields=["last_comment_id", "last_activity_at", "ai_suggestion"])
            cache.delete(f"github_issue_comments_{existing.pk}")
            logger.info(
                "Follow-up task for %d new comment(s) on issue %s#%s",
                len(new_comments),
                repo,
                item.number,
            )
            return False, True

    return False, False
