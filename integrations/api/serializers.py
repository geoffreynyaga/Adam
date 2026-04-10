from github import Auth, Github, GithubException
from rest_framework import serializers

from integrations.models import TrackedRepo, UserGitHubConfig
from core.models import JobContext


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
        help_text='Leave blank to keep existing token.',
    )

    def validate_github_username(self, value: str) -> str:
        value = value.strip().lstrip('@')
        if '@' in value:
            raise serializers.ValidationError(
                'Enter your GitHub username, not your email address.'
            )
        return value

    def validate(self, data: dict) -> dict:
        token = data.get('token', '').strip()
        username = data.get('github_username', '')
        if not token:
            return data
        try:
            gh = Github(auth=Auth.Token(token))
            authed_user = gh.get_user()
            if authed_user.login.lower() != username.lower():
                raise serializers.ValidationError({
                    'token': 'Token does not match the username provided. Check both fields.'
                })
            gh.close()
        except GithubException as exc:
            if exc.status == 401:
                raise serializers.ValidationError({'token': 'Token is invalid or expired.'})
            raise serializers.ValidationError(
                {'token': f"GitHub API error: {exc.data.get('message', str(exc))}"}
            )
        return data


class TrackedRepoSerializer(serializers.ModelSerializer):
    context_slug = serializers.SlugRelatedField(
        source='context',
        slug_field='slug',
        queryset=JobContext.objects.all(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = TrackedRepo
        fields = [
            'id',
            'repo_full_name',
            'context_slug',
            'track_prs_by_author',
            'pr_labels',
            'track_review_requests',
            'issue_labels',
            'track_assigned_issues',
            'is_active',
        ]

    def validate_repo_full_name(self, value: str) -> str:
        # Strip GitHub URL prefix in case the raw URL was submitted directly.
        # Strip trailing slashes so canonical/multipass/ == canonical/multipass.
        value = value.strip()
        if value.startswith('https://github.com/'):
            value = value[len('https://github.com/'):]
        value = value.rstrip('/')
        if '/' not in value:
            raise serializers.ValidationError('Format must be owner/repo, e.g. canonical/multipass.')
        return value
