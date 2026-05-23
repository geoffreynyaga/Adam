from github import Auth, Github, GithubException
from rest_framework import serializers

from core.models import JobContext
from integrations.models import GitHubIssue, GitHubPR, TrackedRepo
from integrations.services.github_related import (
    github_item_attention_label,
    related_task_dicts,
    requires_terminal_attention,
)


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
                raise serializers.ValidationError(
                    {"token": "Token is invalid or expired."}  # nosec B105 - "token" is form field key
                ) from exc
            raise serializers.ValidationError(
                {"token": f"GitHub API error: {exc.data.get('message', str(exc))}"}
            ) from exc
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
    deadline = serializers.DateTimeField(allow_null=True)
    is_boss_of_day = serializers.BooleanField()
    project_title = serializers.CharField(allow_null=True)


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
    requires_attention = serializers.SerializerMethodField()
    attention_label = serializers.SerializerMethodField()
    has_suggestion = serializers.SerializerMethodField()

    class Meta:
        model = GitHubPR
        fields = [
            "id",
            "pr_number",
            "title",
            "url",
            "state",
            "matches_tracking",
            "is_merged",
            "closed_at",
            "merged_at",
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
            "requires_attention",
            "attention_label",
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
        return related_task_dicts(obj, item_type="pr")

    def get_requires_attention(self, obj):
        return requires_terminal_attention(obj, item_type="pr")

    def get_attention_label(self, obj):
        return github_item_attention_label(obj)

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
    requires_attention = serializers.SerializerMethodField()
    attention_label = serializers.SerializerMethodField()
    has_suggestion = serializers.SerializerMethodField()

    class Meta:
        model = GitHubIssue
        fields = [
            "id",
            "issue_number",
            "title",
            "url",
            "state",
            "matches_tracking",
            "closed_at",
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
            "requires_attention",
            "attention_label",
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
        return related_task_dicts(obj, item_type="issue")

    def get_requires_attention(self, obj):
        return requires_terminal_attention(obj, item_type="issue")

    def get_attention_label(self, obj):
        return github_item_attention_label(obj)

    def get_has_suggestion(self, obj):
        return bool(obj.ai_suggestion)
