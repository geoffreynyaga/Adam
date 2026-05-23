import logging

from django.core.cache import cache
from django.db import IntegrityError
from github import Auth, Github, GithubException
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from integrations.api.serializers import (
    GitHubConfigStatusSerializer,
    GitHubConfigWriteSerializer,
    GitHubIssueSerializer,
    GitHubPRSerializer,
    TrackedRepoSerializer,
)
from integrations.models import GitHubIssue, GitHubPR, TrackedRepo, UserGitHubConfig
from integrations.services.github import sync_all_repos
from integrations.services.github_related import related_task_dicts
from tasks.models import TaskStatus

COMMENTS_CACHE_TTL = 6 * 60 * 60  # 6 hours

logger = logging.getLogger(__name__)


class GitHubConfigView(APIView):
    """
    GET  /api/integrations/github/  — returns connection status.
    POST /api/integrations/github/  — saves username and optional token.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        try:
            cfg = request.user.github_config
            data = {
                "configured": True,
                "github_username": cfg.github_username,
                "has_token": cfg.has_token,
                "tracked_repos_count": TrackedRepo.objects.filter(
                    user=request.user, is_active=True
                ).count(),
            }
        except UserGitHubConfig.DoesNotExist:
            data = {
                "configured": False,
                "github_username": None,
                "has_token": False,  # nosec B105 - status flag, not a password
                "tracked_repos_count": 0,
            }
        return Response(GitHubConfigStatusSerializer(data).data)

    def post(self, request: Request) -> Response:
        serializer = GitHubConfigWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        cfg, _ = UserGitHubConfig.objects.get_or_create(user=request.user)
        cfg.github_username = serializer.validated_data["github_username"]

        token = serializer.validated_data.get("token", "").strip()
        if token:
            cfg.set_token(token)

        cfg.save()
        logger.info("GitHub config saved for user %s", request.user)

        return Response({"status": "saved"}, status=200)


class TrackedRepoListCreateView(APIView):
    """
    GET  /api/integrations/github/repos/  — list tracked repos.
    POST /api/integrations/github/repos/  — add a new tracked repo.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        repos = TrackedRepo.objects.filter(user=request.user).order_by("repo_full_name")
        return Response(TrackedRepoSerializer(repos, many=True).data)

    def post(self, request: Request) -> Response:
        serializer = TrackedRepoSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            repo = serializer.save(user=request.user)
        except IntegrityError:
            return Response(
                {
                    "error": f"{request.data.get('repo_full_name', 'That repo')} is already being tracked."
                },
                status=409,
            )
        logger.info("TrackedRepo created: %s for user %s", repo.repo_full_name, request.user)
        return Response(TrackedRepoSerializer(repo).data, status=201)


class TrackedRepoDetailView(APIView):
    """
    DELETE /api/integrations/github/repos/<id>/  — remove a tracked repo.
    """

    permission_classes = [IsAuthenticated]

    def delete(self, request: Request, pk: int) -> Response:
        try:
            repo = TrackedRepo.objects.get(pk=pk, user=request.user)
        except TrackedRepo.DoesNotExist:
            return Response({"error": "Not found."}, status=404)
        repo.delete()
        return Response(status=204)


class GitHubPRCommentsView(APIView):
    """
    GET /api/integrations/github/prs/<pk>/comments/

    Fetches live comments for a tracked PR directly from the GitHub API.
    No data is stored — this is always fresh.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request: Request, pk: int) -> Response:
        try:
            pr = GitHubPR.objects.select_related("repo").get(pk=pk, repo__user=request.user)
        except GitHubPR.DoesNotExist:
            return Response({"error": "Not found."}, status=404)

        cache_key = f"github_pr_comments_{pk}"
        cached = cache.get(cache_key)
        if cached is not None:
            return Response(cached)

        token = self._get_token(request)
        if not token:
            return Response({"error": "No GitHub token configured."}, status=400)

        try:
            gh = Github(auth=Auth.Token(token))
            gh_issue = gh.get_repo(pr.repo.repo_full_name).get_issue(pr.pr_number)
            comments = [
                {
                    "id": c.id,
                    "author": c.user.login if c.user else "?",
                    "body": c.body or "",
                    "created_at": c.created_at.isoformat() if c.created_at else None,
                }
                for c in gh_issue.get_comments()
            ]
            gh.close()
        except GithubException as exc:
            msg = exc.data.get("message", str(exc)) if isinstance(exc.data, dict) else str(exc)
            return Response({"error": f"GitHub API error: {msg}"}, status=502)

        data = {"comments": comments}
        cache.set(cache_key, data, COMMENTS_CACHE_TTL)
        return Response(data)

    def _get_token(self, request) -> str:
        try:
            return request.user.github_config.get_token()
        except UserGitHubConfig.DoesNotExist:
            return ""


class GitHubIssueCommentsView(APIView):
    """
    GET /api/integrations/github/issues/<pk>/comments/

    Fetches live comments for a tracked issue directly from the GitHub API.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request: Request, pk: int) -> Response:
        try:
            issue = GitHubIssue.objects.select_related("repo").get(pk=pk, repo__user=request.user)
        except GitHubIssue.DoesNotExist:
            return Response({"error": "Not found."}, status=404)

        cache_key = f"github_issue_comments_{pk}"
        cached = cache.get(cache_key)
        if cached is not None:
            return Response(cached)

        token = self._get_token(request)
        if not token:
            return Response({"error": "No GitHub token configured."}, status=400)

        try:
            gh = Github(auth=Auth.Token(token))
            gh_issue = gh.get_repo(issue.repo.repo_full_name).get_issue(issue.issue_number)
            comments = [
                {
                    "id": c.id,
                    "author": c.user.login if c.user else "?",
                    "body": c.body or "",
                    "created_at": c.created_at.isoformat() if c.created_at else None,
                }
                for c in gh_issue.get_comments()
            ]
            gh.close()
        except GithubException as exc:
            msg = exc.data.get("message", str(exc)) if isinstance(exc.data, dict) else str(exc)
            return Response({"error": f"GitHub API error: {msg}"}, status=502)

        data = {"comments": comments}
        cache.set(cache_key, data, COMMENTS_CACHE_TTL)
        return Response(data)

    def _get_token(self, request) -> str:
        try:
            return request.user.github_config.get_token()
        except UserGitHubConfig.DoesNotExist:
            return ""


class GitHubSyncView(APIView):
    """
    POST /api/integrations/github/sync/

    Runs one immediate GitHub sync for all active tracked repos.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        result = sync_all_repos(user=request.user)

        return Response(
            {
                "status": "synced",
                "new_prs": result.new_prs,
                "new_issues": result.new_issues,
                "followup_tasks": result.followup_tasks,
                "terminal_items": result.terminal_items,
                "escalated_tasks": result.escalated_tasks,
                "errors": result.errors,
            }
        )


class GitHubActivityView(APIView):
    """
    GET /api/integrations/github/activity/

    Returns top-level stats plus all tracked PRs and issues for the
    authenticated user, ordered by last activity.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        repos = TrackedRepo.objects.filter(user=request.user, is_active=True)

        prs = list(
            GitHubPR.objects.filter(repo__in=repos)
            .select_related("repo", "repo__context", "linked_project")
            .prefetch_related("linked_project__tasks")
            .order_by("-last_activity_at")
        )
        issues = list(
            GitHubIssue.objects.filter(repo__in=repos)
            .select_related("repo", "repo__context", "linked_project")
            .prefetch_related("linked_project__tasks")
            .order_by("-last_activity_at")
        )

        active_task_ids = set()
        for pr in prs:
            active_task_ids.update(
                task["id"]
                for task in related_task_dicts(pr, item_type="pr")
                if task["status"] == TaskStatus.ACTIVE
            )
        for issue in issues:
            active_task_ids.update(
                task["id"]
                for task in related_task_dicts(issue, item_type="issue")
                if task["status"] == TaskStatus.ACTIVE
            )

        visible_prs = [
            pr
            for pr in prs
            if (pr.state == "open" and pr.matches_tracking)
            or any(
                task["status"] == TaskStatus.ACTIVE
                for task in related_task_dicts(pr, item_type="pr")
            )
        ]
        visible_issues = [
            issue
            for issue in issues
            if (issue.state == "open" and issue.matches_tracking)
            or any(
                task["status"] == TaskStatus.ACTIVE
                for task in related_task_dicts(issue, item_type="issue")
            )
        ]

        stats = {
            "open_prs": sum(1 for pr in visible_prs if pr.state == "open"),
            "open_issues": sum(1 for issue in visible_issues if issue.state == "open"),
            "repos_tracked": repos.count(),
            "active_tasks": len(active_task_ids),
        }

        return Response(
            {
                "stats": stats,
                "prs": GitHubPRSerializer(visible_prs, many=True).data,
                "issues": GitHubIssueSerializer(visible_issues, many=True).data,
            }
        )
