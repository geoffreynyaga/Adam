from django import forms
from django.contrib import admin
from django.utils.html import mark_safe

from .models import GitHubIssue, GitHubPR, TrackedRepo, UserGitHubConfig

# ─── Write-only token form ────────────────────────────────────────────────────


class GitHubConfigForm(forms.ModelForm):
    """
    Custom form that presents the GitHub token as a write-only password field.
    - If the field is left blank on edit, the existing token is preserved.
    - The raw encrypted value is never rendered to the browser.
    """

    token = forms.CharField(
        widget=forms.PasswordInput(render_value=False),
        required=False,
        label="GitHub Personal Access Token",
        help_text=(
            "Enter a new token to set or replace it. "
            "Leave blank to keep the existing token unchanged."
        ),
    )

    class Meta:
        model = UserGitHubConfig
        fields = ("user", "github_username", "token")

    def save(self, commit: bool = True):
        instance = super().save(commit=False)
        new_token = self.cleaned_data.get("token", "").strip()
        if new_token:
            instance.set_token(new_token)
        if commit:
            instance.save()
        return instance


# ─── Admin registrations ──────────────────────────────────────────────────────


@admin.register(UserGitHubConfig)
class UserGitHubConfigAdmin(admin.ModelAdmin):
    form = GitHubConfigForm
    list_display = ("user", "github_username", "token_status", "updated_at")
    readonly_fields = ("token_status", "created_at", "updated_at")
    # Never expose _token_encrypted in fieldsets
    fields = ("user", "github_username", "token", "token_status", "created_at", "updated_at")

    @admin.display(description="Token")
    def token_status(self, obj):
        if obj.has_token:
            return mark_safe(  # noqa: S308 - static HTML, no user input
                '<span style="color:#16a34a;font-weight:600;">&#9679;&#9679;&#9679;&#9679;&#9679;&#9679;&#9679;&#9679; set</span>'
            )
        return mark_safe('<span style="color:#dc2626;">not set</span>')  # noqa: S308 - static HTML


@admin.register(TrackedRepo)
class TrackedRepoAdmin(admin.ModelAdmin):
    list_display = (
        "repo_full_name",
        "user",
        "context",
        "is_active",
        "track_prs_by_author",
        "track_review_requests",
        "track_assigned_issues",
        "created_at",
    )
    list_filter = ("is_active", "context", "track_prs_by_author", "track_review_requests")
    search_fields = ("repo_full_name",)
    fieldsets = (
        (
            None,
            {
                "fields": ("user", "repo_full_name", "context", "is_active"),
            },
        ),
        (
            "PR Tracking",
            {
                "fields": ("track_prs_by_author", "pr_labels", "track_review_requests"),
            },
        ),
        (
            "Issue Tracking",
            {
                "fields": ("issue_labels", "track_assigned_issues"),
            },
        ),
    )


@admin.register(GitHubPR)
class GitHubPRAdmin(admin.ModelAdmin):
    list_display = (
        "__str__",
        "state",
        "author",
        "last_comment_id",
        "last_activity_at",
        "linked_project",
    )
    list_filter = ("state", "repo")
    search_fields = ("title", "author")
    readonly_fields = ("first_seen_at",)


@admin.register(GitHubIssue)
class GitHubIssueAdmin(admin.ModelAdmin):
    list_display = (
        "__str__",
        "state",
        "author",
        "last_comment_id",
        "last_activity_at",
        "linked_project",
    )
    list_filter = ("state", "repo")
    search_fields = ("title", "author")
    readonly_fields = ("first_seen_at",)
