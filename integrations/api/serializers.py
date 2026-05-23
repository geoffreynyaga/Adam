from django.db.models import Q
from github import Auth, Github, GithubException
from rest_framework import serializers

from core.models import JobContext
from integrations.models import GitHubIssue, GitHubPR, TrackedRepo
from tasks.models import Task, TaskStatus


class GitHubConfigStatusSerializer(serializers.Serializer):
    """Read-only status returned by GET /api/integrations/github/."""

    configured = serializers.BooleanField()
    github_username = serializers.CharField(allow_null=True)
    has_token = serializers.BooleanField()
    tracked_repos_count = serializers.IntegerField()


class GitHubConfigWriteSerializer(serializers.Serializer):
    """Write payload for POST /api/integrations/github/."""

    github_username = serializers.CharField(max_length=100)
    token = serializers.CharField(
        required=False,
        allow_blank=True,
        write_only=True,
        help_text="Leave blank to keep existing token.",
    )

    def validate_github_username(self, value: str) -> str:
        value = value.strip().lstrip("@")
        if "@" in value:
            raise serializers.ValidationError("Enter your GitHub username, not your email address.")
        return value

    def validate(self, data: dict) -> dict:
        token = data.get("token", "").strip()
        username = data.get("github_username", "")
        if not token:
            return data
        try:
            gh = Github(auth=Auth.Token(token))
            authed_user = gh.get_user()
            if authed_user.login.lower() != username.lower():
                raise serializers.ValidationError(
                    {"token": "Token does not match the username provided. Check both fields."}  # nosec B105 - "token" is form field key, not a password
                )
            gh.close()
        except GithubException as exc:
            if exc.status == 401:
                raise serializers.ValidationError({"token": "Token is invalid or expired."})  # nosec B105 - "token" is form field key
            raise serializers.ValidationError(
                {"token": f"GitHub API error: {exc.data.get('message', str(exc))}"}
            )
        return data


class TrackedRepoSerializer(serializers.ModelSerializer):
    context_slug = serializers.SlugRelatedField(
        source="context",
        slug_field="slug",
        queryset=JobContext.objects.all(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = TrackedRepo
        fields = [
            "id",
            "repo_full_name",
            "context_slug",
            "track_prs_by_author",
            "pr_labels",
            "track_review_requests",
            "issue_labels",
            "track_assigned_issues",
            "is_active",
        ]

    def validate_repo_full_name(self, value: str) -> str:
        # Strip GitHub URL prefix in case the raw URL was submitted directly.
        # Strip trailing slashes so canonical/multipass/ == canonical/multipass.
        value = value.strip()
        if value.startswith("https://github.com/"):
            value = value[len("https://github.com/") :]
        value = value.rstrip("/")
        if "/" not in value:
            raise serializers.ValidationError(
                "Format must be owner/repo, e.g. canonical/multipass."
            )
        return value


# ─── Activity feed serializers ────────────────────────────────────────────────


class LinkedTaskSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    status = serializers.CharField()
    priority = serializers.IntegerField()
    project_title = serializers.CharField(allow_null=True)


def _task_reference_query(*, repo_name: str, url: str, number: int, item_type: str) -> Q:
    if item_type == "pr":
        fragments = [
            url,
            f"/pull/{number}",
            f"pull/{number}",
            f"PR #{number}",
            f"PR#{number}",
            f"pull request #{number}",
            f"{repo_name}#{number}",
        ]
    else:
        fragments = [
            url,
            f"/issues/{number}",
            f"issues/{number}",
            f"issue #{number}",
            f"issue#{number}",
            f"{repo_name}#{number}",
        ]

    query = Q()
    for fragment in fragments:
        query |= Q(title__icontains=fragment) | Q(ai_description__icontains=fragment)
    return query


def related_tasks_for_github_item(obj, *, item_type: str, limit: int | None = None) -> list[dict]:
    number = obj.pr_number if item_type == "pr" else obj.issue_number
    qs = (
        Task.objects.filter(created_by=obj.repo.user, parent__isnull=True)
        .filter(
            _task_reference_query(
                repo_name=obj.repo.repo_full_name,
                url=obj.url,
                number=number,
                item_type=item_type,
            )
        )
        .select_related("project")
    )

    tasks = [
        {
            "id": task.id,
            "title": task.title,
            "status": task.status,
            "priority": task.priority,
            "project_title": task.project.title if task.project else None,
        }
        for task in qs
    ]
    tasks.sort(key=lambda task: (task["status"] != TaskStatus.ACTIVE, task["priority"], task["title"]))
    return tasks[:limit] if limit else tasks


class GitHubPRSerializer(serializers.ModelSerializer):
    repo_name = serializers.CharField(source="repo.repo_full_name", read_only=True)
    context_name = serializers.SerializerMethodField()
    project_title = serializers.CharField(
        source="linked_project.title", allow_null=True, read_only=True
    )
    project_id = serializers.IntegerField(
        source="linked_project.id", allow_null=True, read_only=True
    )
    active_tasks = serializers.SerializerMethodField()
    related_tasks = serializers.SerializerMethodField()
    has_suggestion = serializers.SerializerMethodField()

    class Meta:
        model = GitHubPR
        fields = [
            "id",
            "pr_number",
            "title",
            "url",
            "state",
            "author",
            "labels",
            "body",
            "ai_suggestion",
            "last_activity_at",
            "first_seen_at",
            "repo_name",
            "context_name",
            "project_title",
            "project_id",
            "active_tasks",
            "related_tasks",
            "has_suggestion",
        ]

    def get_context_name(self, obj):
        ctx = obj.repo.context
        return ctx.name if ctx else None

    def get_active_tasks(self, obj):
        if not obj.linked_project:
            return []
        tasks = obj.linked_project.tasks.filter(status="active").values(
            "id", "title", "status", "priority"
        )
        return list(tasks)

    def get_related_tasks(self, obj):
        return related_tasks_for_github_item(obj, item_type="pr")

    def get_has_suggestion(self, obj):
        return bool(obj.ai_suggestion)


class GitHubIssueSerializer(serializers.ModelSerializer):
    repo_name = serializers.CharField(source="repo.repo_full_name", read_only=True)
    context_name = serializers.SerializerMethodField()
    project_title = serializers.CharField(
        source="linked_project.title", allow_null=True, read_only=True
    )
    project_id = serializers.IntegerField(
        source="linked_project.id", allow_null=True, read_only=True
    )
    active_tasks = serializers.SerializerMethodField()
    related_tasks = serializers.SerializerMethodField()
    has_suggestion = serializers.SerializerMethodField()

    class Meta:
        model = GitHubIssue
        fields = [
            "id",
            "issue_number",
            "title",
            "url",
            "state",
            "author",
            "labels",
            "body",
            "ai_suggestion",
            "last_activity_at",
            "first_seen_at",
            "repo_name",
            "context_name",
            "project_title",
            "project_id",
            "active_tasks",
            "related_tasks",
            "has_suggestion",
        ]

    def get_context_name(self, obj):
        ctx = obj.repo.context
        return ctx.name if ctx else None

    def get_active_tasks(self, obj):
        if not obj.linked_project:
            return []
        tasks = obj.linked_project.tasks.filter(status="active").values(
            "id", "title", "status", "priority"
        )
        return list(tasks)

    def get_related_tasks(self, obj):
        return related_tasks_for_github_item(obj, item_type="issue")

    def get_has_suggestion(self, obj):
        return bool(obj.ai_suggestion)
