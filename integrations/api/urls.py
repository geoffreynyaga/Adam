from django.urls import path

from .views import GitHubConfigView, TrackedRepoDetailView, TrackedRepoListCreateView

urlpatterns = [
    path('github/', GitHubConfigView.as_view(), name='github-config'),
    path('github/repos/', TrackedRepoListCreateView.as_view(), name='github-repos'),
    path('github/repos/<int:pk>/', TrackedRepoDetailView.as_view(), name='github-repo-detail'),
]
