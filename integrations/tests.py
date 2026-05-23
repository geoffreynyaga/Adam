import base64
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from cryptography.fernet import Fernet
from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from integrations.models import GitHubIssue, GitHubPR, TrackedRepo, UserGitHubConfig
from integrations.services.github import _GHItem, _process_issue, _process_pr, _refresh_open_prs
from tasks.models import Project, Task, TaskSource, TaskStatus

User = get_user_model()


def make_user(email="octocat@example.com"):
    return User.objects.create_user(email=email, password="pass", first_name="Octo")


def make_client(user=None):
    client = APIClient()
    if user is not None:
        client.force_authenticate(user=user)
    return client


class UserGitHubConfigTokenTests(SimpleTestCase):
    @override_settings(SECRET_KEY="short-prod-key")
    def test_set_and_get_token_with_short_secret_key(self):
        cfg = UserGitHubConfig(github_username="octocat")

        cfg.set_token("ghp_example_token")

        self.assertTrue(cfg._token_encrypted)
        self.assertEqual(cfg.get_token(), "ghp_example_token")

    @override_settings(SECRET_KEY="abcdefghijklmnopqrstuvwxyz1234567890")
    def test_get_token_supports_legacy_secret_key_derivation(self):
        legacy_key = base64.urlsafe_b64encode(b"abcdefghijklmnopqrstuvwxyz123456")
        legacy_fernet = Fernet(legacy_key)

        cfg = UserGitHubConfig(github_username="octocat")
        cfg._token_encrypted = legacy_fernet.encrypt(b"ghp_legacy_token").decode("utf-8")

        self.assertEqual(cfg.get_token(), "ghp_legacy_token")


def test_poll_github_schedule_runs_every_two_hours_from_9am_to_7pm_eat():
    schedule = settings.CELERY_BEAT_SCHEDULE["poll-github"]["schedule"]

    assert schedule._orig_minute == 0
    assert schedule._orig_hour == "6,8,10,12,14,16"


@pytest.mark.django_db
def test_github_activity_returns_related_tasks_that_reference_items():
    user = make_user()
    repo = TrackedRepo.objects.create(user=user, repo_full_name="canonical/multipass")
    linked_project = Project.objects.create(title="Tracked GitHub work", created_by=user)
    other_project = Project.objects.create(title="Other GitHub work", created_by=user)
    now = timezone.now()

    GitHubPR.objects.create(
        repo=repo,
        pr_number=4888,
        title="Update docs",
        url="https://github.com/canonical/multipass/pull/4888",
        state="open",
        author="octocat",
        labels=["documentation"],
        linked_project=linked_project,
        last_activity_at=now,
    )
    GitHubPR.objects.create(
        repo=repo,
        pr_number=4999,
        title="Merged docs cleanup",
        url="https://github.com/canonical/multipass/pull/4999",
        state="closed",
        matches_tracking=False,
        is_merged=True,
        author="octocat",
        labels=["documentation"],
        last_activity_at=now,
    )
    GitHubPR.objects.create(
        repo=repo,
        pr_number=5000,
        title="No longer tracked but still open",
        url="https://github.com/canonical/multipass/pull/5000",
        state="open",
        matches_tracking=False,
        author="octocat",
        labels=["documentation"],
        last_activity_at=now,
    )
    GitHubIssue.objects.create(
        repo=repo,
        issue_number=12,
        title="Fix docs issue",
        url="https://github.com/canonical/multipass/issues/12",
        state="open",
        author="octocat",
        labels=["documentation"],
        linked_project=linked_project,
        last_activity_at=now,
    )
    Task.objects.create(
        title="Legacy project task without PR reference",
        project=linked_project,
        source=TaskSource.GITHUB,
        status=TaskStatus.ACTIVE,
        created_by=user,
    )
    Task.objects.create(
        title="Review PR #4888",
        project=None,
        source=TaskSource.MANUAL,
        status=TaskStatus.ACTIVE,
        created_by=user,
    )
    Task.objects.create(
        title="Completed tracked task",
        ai_description="https://github.com/canonical/multipass/pull/4888",
        project=None,
        source=TaskSource.GITHUB,
        status=TaskStatus.COMPLETED,
        created_by=user,
    )
    Task.objects.create(
        title="Resolve merged PR #4999",
        project=None,
        source=TaskSource.MANUAL,
        status=TaskStatus.ACTIVE,
        created_by=user,
    )
    Task.objects.create(
        title="Hidden open PR #5000 task",
        project=None,
        source=TaskSource.MANUAL,
        status=TaskStatus.ACTIVE,
        created_by=user,
    )
    Task.objects.create(
        title="Investigate crash report",
        ai_description="https://github.com/canonical/multipass/issues/12",
        project=None,
        source=TaskSource.MANUAL,
        status=TaskStatus.ACTIVE,
        created_by=user,
    )
    Task.objects.create(
        title="Unrelated GitHub task",
        project=other_project,
        source=TaskSource.GITHUB,
        status=TaskStatus.ACTIVE,
        created_by=user,
    )

    response = make_client(user).get("/api/integrations/github/activity/")

    assert response.status_code == 200
    assert response.data["stats"]["open_prs"] == 1
    assert response.data["stats"]["open_issues"] == 1
    assert response.data["stats"]["active_tasks"] == 3

    prs_by_number = {item["pr_number"]: item for item in response.data["prs"]}
    assert set(prs_by_number) == {4888, 4999}
    assert prs_by_number[4999]["requires_attention"] is True
    assert prs_by_number[4999]["attention_label"] == "Merged"
    assert [task["title"] for task in prs_by_number[4888]["related_tasks"]] == [
        "Review PR #4888",
        "Completed tracked task",
    ]
    assert [task["title"] for task in response.data["issues"][0]["related_tasks"]] == [
        "Investigate crash report",
    ]


@pytest.mark.django_db
def test_github_sync_endpoint_runs_sync_immediately():
    user = make_user()
    result = SimpleNamespace(
        new_prs=2,
        new_issues=1,
        followup_tasks=3,
        terminal_items=1,
        escalated_tasks=2,
        errors=["Skipped one repo"],
    )

    with patch("integrations.api.views.sync_all_repos", return_value=result) as sync_all:
        response = make_client(user).post("/api/integrations/github/sync/")

    assert response.status_code == 200
    assert response.data == {
        "status": "synced",
        "new_prs": 2,
        "new_issues": 1,
        "followup_tasks": 3,
        "terminal_items": 1,
        "escalated_tasks": 2,
        "errors": ["Skipped one repo"],
    }
    sync_all.assert_called_once_with(user=user)


@pytest.mark.django_db
def test_github_sync_endpoint_requires_authentication():
    response = make_client().post("/api/integrations/github/sync/")

    assert response.status_code == 401


@pytest.mark.django_db
def test_first_seen_github_pr_records_snapshot_without_project_or_task():
    user = make_user()
    repo = TrackedRepo.objects.create(user=user, repo_full_name="canonical/multipass")
    item = _GHItem(
        number=4888,
        title="Update snap docs",
        html_url="https://github.com/canonical/multipass/pull/4888",
        state="open",
        author="octocat",
        labels=["documentation"],
        body="Docs update",
        comment_count=0,
        created_at=timezone.now(),
    )

    with patch("integrations.services.github._get_current_max_comment_id", return_value=987):
        created, followup = _process_pr(item, repo, gh_repo=SimpleNamespace())

    assert created is True
    assert followup is False
    pr = GitHubPR.objects.get(repo=repo, pr_number=4888)
    assert pr.linked_project_id is None
    assert pr.last_comment_id == 987
    assert Project.objects.count() == 0
    assert Task.objects.count() == 0


@pytest.mark.django_db
def test_first_seen_github_issue_records_snapshot_without_project_or_task():
    user = make_user()
    repo = TrackedRepo.objects.create(user=user, repo_full_name="canonical/multipass")
    item = _GHItem(
        number=42,
        title="Fix launcher crash",
        html_url="https://github.com/canonical/multipass/issues/42",
        state="open",
        author="octocat",
        labels=["bug"],
        body="Crash details",
        comment_count=0,
        created_at=timezone.now(),
    )

    with patch("integrations.services.github._get_current_max_comment_id", return_value=654):
        created, followup = _process_issue(item, repo, gh_repo=SimpleNamespace())

    assert created is True
    assert followup is False
    issue = GitHubIssue.objects.get(repo=repo, issue_number=42)
    assert issue.linked_project_id is None
    assert issue.last_comment_id == 654
    assert Project.objects.count() == 0
    assert Task.objects.count() == 0


@pytest.mark.django_db
def test_open_pr_refresh_marks_merged_and_escalates_related_tasks_even_when_seen_in_search():
    user = make_user()
    repo = TrackedRepo.objects.create(user=user, repo_full_name="example/app")
    pr = GitHubPR.objects.create(
        repo=repo,
        pr_number=7,
        title="Original open PR",
        url="https://github.com/example/app/pull/7",
        state="open",
        author="octocat",
        labels=["feature"],
        last_activity_at=timezone.now(),
    )
    active = Task.objects.create(
        title="Review PR #7 before release",
        status=TaskStatus.ACTIVE,
        priority=3,
        created_by=user,
    )
    done = Task.objects.create(
        title="Completed PR #7 task",
        status=TaskStatus.COMPLETED,
        priority=4,
        created_by=user,
    )
    closed_at = timezone.now()
    gh_pr = SimpleNamespace(
        state="closed",
        merged=True,
        closed_at=closed_at,
        merged_at=closed_at,
        title="Merged PR from GitHub",
        body="Merged body",
        html_url=pr.url,
        user=SimpleNamespace(login="octocat"),
        labels=[SimpleNamespace(name="feature")],
    )
    gh_repo = SimpleNamespace(get_pull=lambda number: gh_pr)
    result = SimpleNamespace(terminal_items=0, escalated_tasks=0)

    _refresh_open_prs(repo, gh_repo, seen_open_numbers={7}, result=result)

    pr.refresh_from_db()
    active.refresh_from_db()
    done.refresh_from_db()

    assert pr.state == "closed"
    assert pr.matches_tracking is False
    assert pr.is_merged is True
    assert pr.merged_at == closed_at
    assert result.terminal_items == 1
    assert result.escalated_tasks == 1
    assert active.priority == 1
    assert active.deadline is not None
    assert active.is_boss_of_day is True
    assert "GitHub state changed" in active.ai_description
    assert done.priority == 4
