from django.urls import path

from .views import (
    BatchListView,
    EventDetailView,
    EventListView,
    FeedCreateView,
    FeedDetailView,
    FeedListView,
    ImportView,
)

urlpatterns = [
    path('feeds/', FeedListView.as_view(), name='calendar-feed-list'),
    path('feeds/create/', FeedCreateView.as_view(), name='calendar-feed-create'),
    path('feeds/<int:pk>/', FeedDetailView.as_view(), name='calendar-feed-detail'),
    path('feeds/<int:pk>/import/', ImportView.as_view(), name='calendar-feed-import'),
    path('feeds/<int:pk>/batches/', BatchListView.as_view(), name='calendar-feed-batches'),
    path('events/', EventListView.as_view(), name='calendar-event-list'),
    path('events/<int:pk>/', EventDetailView.as_view(), name='calendar-event-detail'),
]
