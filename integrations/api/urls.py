from django.urls import path

from .views import (
    GitHubActivityView,
    GitHubConfigView,
    GitHubIssueCommentsView,
    GitHubPRCommentsView,
    GitHubSyncView,
    TrackedRepoDetailView,
    TrackedRepoListCreateView,
)

urlpatterns = [
    path("github/", GitHubConfigView.as_view(), name="github-config"),
    path("github/repos/", TrackedRepoListCreateView.as_view(), name="github-repos"),
    path("github/repos/<int:pk>/", TrackedRepoDetailView.as_view(), name="github-repo-detail"),
    path("github/activity/", GitHubActivityView.as_view(), name="github-activity"),
    path("github/sync/", GitHubSyncView.as_view(), name="github-sync"),
    path(
        "github/prs/<int:pk>/comments/", GitHubPRCommentsView.as_view(), name="github-pr-comments"
    ),
    path(
        "github/issues/<int:pk>/comments/",
        GitHubIssueCommentsView.as_view(),
        name="github-issue-comments",
    ),
]
