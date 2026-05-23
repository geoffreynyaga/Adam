from django.urls import path

from intelligence.api.capture_views import (
    ConfirmCaptureView,
    DiscardCaptureView,
    ProcessCaptureView,
)

from .views import (
    ProjectCreateView,
    ProjectListView,
    ProjectRetrieveUpdateView,
    SubTaskCreateView,
    TaskCreateView,
    TaskListView,
    TaskRetrieveUpdateView,
    WeeklyStatsView,
)

urlpatterns = [
    # Projects
    path("projects/", ProjectListView.as_view(), name="project-list"),
    path("projects/create/", ProjectCreateView.as_view(), name="project-create"),
    path("projects/<int:pk>/", ProjectRetrieveUpdateView.as_view(), name="project-detail"),
    # Capture
    path("capture/process/", ProcessCaptureView.as_view(), name="capture-process"),
    path("capture/confirm/", ConfirmCaptureView.as_view(), name="capture-confirm"),
    path("capture/discard/", DiscardCaptureView.as_view(), name="capture-discard"),
    # Analytics
    path("weekly-stats/", WeeklyStatsView.as_view(), name="weekly-stats"),
    # Tasks
    path("", TaskListView.as_view(), name="task-list"),
    path("create/", TaskCreateView.as_view(), name="task-create"),
    path("<int:pk>/", TaskRetrieveUpdateView.as_view(), name="task-detail"),
    path("<int:parent_id>/subtasks/", SubTaskCreateView.as_view(), name="subtask-create"),
]
