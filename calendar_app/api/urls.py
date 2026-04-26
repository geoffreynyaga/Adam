from django.urls import path

from .views import (
    MeetingDetailView,
    MeetingListView,
    StagedCalendarEventNotesView,
    StagedCalendarEventSyncView,
)

urlpatterns = [
    path('meetings/', MeetingListView.as_view(), name='calendar-meeting-list'),
    path('meetings/<int:pk>/', MeetingDetailView.as_view(), name='calendar-meeting-detail'),
    path('staged-events/sync/', StagedCalendarEventSyncView.as_view(), name='calendar-staged-event-sync'),
    path('staged-events/<int:pk>/notes/', StagedCalendarEventNotesView.as_view(), name='calendar-staged-event-notes'),
]
