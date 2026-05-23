import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.db import models

from core.models import JobContext
from tasks.models import Project

# ─── Encryption helpers ───────────────────────────────────────────────────────


def _build_fernet(secret: str) -> Fernet:
    digest = hashlib.sha256(secret.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def _get_fernet() -> Fernet:
    """Derive a stable Fernet key from Django's SECRET_KEY."""
    secret = getattr(settings, "SECRET_KEY", "")
    if not secret:
        raise ImproperlyConfigured("SECRET_KEY must be set to encrypt GitHub tokens.")
    return _build_fernet(secret)


def _get_legacy_fernet() -> Fernet | None:
    """Return the original Fernet derivation used before key hashing."""
    secret = getattr(settings, "SECRET_KEY", "")
    raw = secret[:32].encode("utf-8")
    if len(raw) != 32:
        return None
    return Fernet(base64.urlsafe_b64encode(raw))


# ─── GitHub config (one per user) ────────────────────────────────────────────


class UserGitHubConfig(models.Model):
    """
    Stores the GitHub personal access token and username for a user.
    The token is Fernet-encrypted at rest and never exposed in plain text
    via the Django admin.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="github_config",
    )
    github_username = models.CharField(
        max_length=100,
        help_text="Your GitHub login handle, e.g. geoffreynyaga",
    )
    _token_encrypted = models.TextField(
        blank=True,
        help_text="Fernet-encrypted GitHub personal access token. Do not edit directly.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "GitHub Config"
        verbose_name_plural = "GitHub Configs"

    def __str__(self) -> str:
        return f"GitHub config for {self.user}"

    def set_token(self, plain_token: str) -> None:
        """Encrypt and store a plain-text GitHub PAT."""
        f = _get_fernet()
        self._token_encrypted = f.encrypt(plain_token.encode("utf-8")).decode("utf-8")

    def get_token(self) -> str:
        """Decrypt and return the stored GitHub PAT."""
        if not self._token_encrypted:
            return ""

        encrypted = self._token_encrypted.encode("utf-8")
        for fernet in (_get_fernet(), _get_legacy_fernet()):
            if fernet is None:
                continue
            try:
                return fernet.decrypt(encrypted).decode("utf-8")
            except InvalidToken:
                continue

        raise InvalidToken(
            "Stored GitHub token could not be decrypted with the configured SECRET_KEY."
        )

    @property
    def has_token(self) -> bool:
        return bool(self._token_encrypted)


# ─── Tracked repositories ─────────────────────────────────────────────────────


class TrackedRepo(models.Model):
    """
    A GitHub repository to monitor for PRs and issues.

    Each repo maps to a job context so tasks/projects created from it get the
    right attribution automatically.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="tracked_repos",
    )
    repo_full_name = models.CharField(
        max_length=200,
        help_text="owner/repo format, e.g. canonical/multipass",
    )
    context = models.ForeignKey(
        JobContext,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="tracked_repos",
        help_text="Job context applied to all tasks and projects created from this repo.",
    )

    # ── PR tracking flags ──
    track_prs_by_author = models.BooleanField(
        default=True,
        help_text="Track open PRs authored by the configured GitHub username.",
    )
    pr_labels = models.CharField(
        max_length=500,
        blank=True,
        help_text="Comma-separated label names to watch. e.g. documentation,needs-review",
    )
    track_review_requests = models.BooleanField(
        default=True,
        help_text="Track open PRs where your review has been requested.",
    )

    # ── Issue tracking flags ──
    issue_labels = models.CharField(
        max_length=500,
        blank=True,
        help_text="Comma-separated label names. Issues with any of these labels are tracked.",
    )
    track_assigned_issues = models.BooleanField(
        default=True,
        help_text="Track open issues assigned to the configured GitHub username.",
    )

    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("user", "repo_full_name")
        ordering = ["repo_full_name"]
        verbose_name = "Tracked Repo"
        verbose_name_plural = "Tracked Repos"

    def __str__(self) -> str:
        return self.repo_full_name

    def get_pr_labels_list(self) -> list[str]:
        return [label.strip() for label in self.pr_labels.split(",") if label.strip()]

    def get_issue_labels_list(self) -> list[str]:
        return [label.strip() for label in self.issue_labels.split(",") if label.strip()]


# ─── Snapshot models ──────────────────────────────────────────────────────────


class GitHubPR(models.Model):
    """
    Snapshot of a GitHub pull request seen during polling.

    last_comment_id stores the GitHub comment ID (globally unique integer) of
    the most recent comment we have analysed. On the next poll, any comment
    with id > last_comment_id is considered new activity and triggers a
    follow-up task + Claude suggestion.

    Setting last_comment_id=0 on first encounter means the next poll will
    treat all comments as new — so we initialise it to the current max
    comment ID when first creating the record.
    """

    repo = models.ForeignKey(
        TrackedRepo,
        on_delete=models.CASCADE,
        related_name="pull_requests",
    )
    pr_number = models.IntegerField()
    title = models.CharField(max_length=500)
    body = models.TextField(
        blank=True,
        help_text="Original PR description from GitHub.",
    )
    url = models.URLField()
    state = models.CharField(max_length=20, default="open")
    matches_tracking = models.BooleanField(default=True)
    is_merged = models.BooleanField(default=False)
    closed_at = models.DateTimeField(null=True, blank=True)
    merged_at = models.DateTimeField(null=True, blank=True)
    author = models.CharField(max_length=100)
    labels = models.JSONField(default=list)

    # ── Comment tracking ──
    # We store the GitHub comment ID (not a count) so we can fetch only
    # comments newer than what we last saw. GitHub comment IDs are globally
    # unique monotonically increasing integers.
    last_comment_id = models.BigIntegerField(
        default=0,
        help_text=(
            "GitHub ID of the most recent comment analysed. "
            "Comments with id > this value are treated as new on the next poll."
        ),
    )

    last_activity_at = models.DateTimeField(null=True, blank=True)

    # ── AI fields ──
    ai_suggestion = models.TextField(
        blank=True,
        help_text=(
            "Claude-generated response suggestion or action plan, "
            "updated whenever new comments arrive."
        ),
    )

    linked_project = models.ForeignKey(
        Project,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="github_prs",
    )
    first_seen_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("repo", "pr_number")
        ordering = ["-last_activity_at"]
        verbose_name = "GitHub PR"
        verbose_name_plural = "GitHub PRs"

    def __str__(self) -> str:
        return f"#{self.pr_number}: {self.title}"


class GitHubIssue(models.Model):
    """
    Snapshot of a GitHub issue seen during polling.

    Uses the same last_comment_id tracking strategy as GitHubPR.
    """

    repo = models.ForeignKey(
        TrackedRepo,
        on_delete=models.CASCADE,
        related_name="issues",
    )
    issue_number = models.IntegerField()
    title = models.CharField(max_length=500)
    body = models.TextField(
        blank=True,
        help_text="Original issue description from GitHub.",
    )
    url = models.URLField()
    state = models.CharField(max_length=20, default="open")
    matches_tracking = models.BooleanField(default=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    author = models.CharField(max_length=100)
    labels = models.JSONField(default=list)

    # ── Comment tracking ──
    last_comment_id = models.BigIntegerField(
        default=0,
        help_text=(
            "GitHub ID of the most recent comment analysed. "
            "Comments with id > this value are treated as new on the next poll."
        ),
    )

    last_activity_at = models.DateTimeField(null=True, blank=True)

    # ── AI fields ──
    ai_suggestion = models.TextField(
        blank=True,
        help_text=(
            "Claude-generated response suggestion or action plan, "
            "updated whenever new comments arrive."
        ),
    )

    linked_project = models.ForeignKey(
        Project,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="github_issues",
    )
    first_seen_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("repo", "issue_number")
        ordering = ["-last_activity_at"]
        verbose_name = "GitHub Issue"
        verbose_name_plural = "GitHub Issues"

    def __str__(self) -> str:
        return f"issue#{self.issue_number} - {self.title}"
