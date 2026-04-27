from django.urls import path

from .views import (
    CalendarSettingsView,
    MeetingAttendeesView,
    MeetingDetailView,
    MeetingListView,
    MeetingNotesView,
    MeetingSuggestionApproveView,
    MeetingSuggestionDismissView,
    MeetingSuggestionListView,
    StagedCalendarEventAttendeesView,
    StagedCalendarEventListView,
    StagedCalendarEventNotesView,
    StagedCalendarEventSyncView,
)

urlpatterns = [
    path('settings/', CalendarSettingsView.as_view(), name='calendar-settings'),
    path('meetings/', MeetingListView.as_view(), name='calendar-meeting-list'),
    path('meetings/<int:pk>/', MeetingDetailView.as_view(), name='calendar-meeting-detail'),
    path('meetings/<int:pk>/notes/', MeetingNotesView.as_view(), name='calendar-meeting-notes'),
    path('meetings/<int:pk>/attendees/', MeetingAttendeesView.as_view(), name='calendar-meeting-attendees'),
    path('meetings/suggestions/', MeetingSuggestionListView.as_view(), name='calendar-suggestion-list'),
    path('meetings/suggestions/<int:pk>/approve/', MeetingSuggestionApproveView.as_view(), name='calendar-suggestion-approve'),
    path('meetings/suggestions/<int:pk>/dismiss/', MeetingSuggestionDismissView.as_view(), name='calendar-suggestion-dismiss'),
    path('staged-events/', StagedCalendarEventListView.as_view(), name='calendar-staged-event-list'),
    path('staged-events/sync/', StagedCalendarEventSyncView.as_view(), name='calendar-staged-event-sync'),
    path('staged-events/<int:pk>/attendees/', StagedCalendarEventAttendeesView.as_view(), name='calendar-staged-event-attendees'),
    path('staged-events/<int:pk>/notes/', StagedCalendarEventNotesView.as_view(), name='calendar-staged-event-notes'),
]
