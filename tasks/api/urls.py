from django.urls import path

from .views import (
    ProjectCreateView,
    ProjectListView,
    ProjectRetrieveUpdateView,
    TaskCreateView,
    TaskListView,
    TaskRetrieveUpdateView,
)

urlpatterns = [
    path('projects/', ProjectListView.as_view(), name='project-list'),
    path('projects/create/', ProjectCreateView.as_view(), name='project-create'),
    path('projects/<int:pk>/', ProjectRetrieveUpdateView.as_view(), name='project-detail'),
    path('', TaskListView.as_view(), name='task-list'),
    path('create/', TaskCreateView.as_view(), name='task-create'),
    path('<int:pk>/', TaskRetrieveUpdateView.as_view(), name='task-detail'),
]
