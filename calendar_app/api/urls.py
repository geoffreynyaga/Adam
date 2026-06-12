from django.urls import path

from .views import (
    CalendarSettingsView,
    MeetingAcceptView,
    MeetingAttendeesView,
    MeetingDetailView,
    MeetingListView,
    MeetingNotesView,
    MeetingRecurrenceSuggestionsView,
    MeetingRenameNotesView,
    MeetingSettingsView,
    MeetingSuggestionApproveView,
    MeetingSuggestionDismissView,
    MeetingSuggestionListView,
    MeetingUnattendedView,
    StagedCalendarEventAttendeesView,
    StagedCalendarEventListView,
    StagedCalendarEventNotesView,
    StagedCalendarEventSyncView,
    StagedEventAcceptView,
)

urlpatterns = [
    path("settings/", CalendarSettingsView.as_view(), name="calendar-settings"),
    path("meetings/", MeetingListView.as_view(), name="calendar-meeting-list"),
    path("meetings/<int:pk>/", MeetingDetailView.as_view(), name="calendar-meeting-detail"),
    path("meetings/<int:pk>/accept/", MeetingAcceptView.as_view(), name="calendar-meeting-accept"),
    path(
        "meetings/<int:pk>/unattended/",
        MeetingUnattendedView.as_view(),
        name="calendar-meeting-unattended",
    ),
    path("meetings/<int:pk>/notes/", MeetingNotesView.as_view(), name="calendar-meeting-notes"),
    path(
        "meetings/<int:pk>/rename-notes/",
        MeetingRenameNotesView.as_view(),
        name="calendar-meeting-rename-notes",
    ),
    path(
        "meetings/<int:pk>/settings/",
        MeetingSettingsView.as_view(),
        name="calendar-meeting-settings",
    ),
    path(
        "meetings/<int:pk>/attendees/",
        MeetingAttendeesView.as_view(),
        name="calendar-meeting-attendees",
    ),
    path(
        "meetings/recurrence-suggestions/",
        MeetingRecurrenceSuggestionsView.as_view(),
        name="calendar-recurrence-suggestions",
    ),
    path(
        "meetings/suggestions/",
        MeetingSuggestionListView.as_view(),
        name="calendar-suggestion-list",
    ),
    path(
        "meetings/suggestions/<int:pk>/approve/",
        MeetingSuggestionApproveView.as_view(),
        name="calendar-suggestion-approve",
    ),
    path(
        "meetings/suggestions/<int:pk>/dismiss/",
        MeetingSuggestionDismissView.as_view(),
        name="calendar-suggestion-dismiss",
    ),
    path(
        "staged-events/", StagedCalendarEventListView.as_view(), name="calendar-staged-event-list"
    ),
    path(
        "staged-events/sync/",
        StagedCalendarEventSyncView.as_view(),
        name="calendar-staged-event-sync",
    ),
    path(
        "staged-events/<int:pk>/accept/",
        StagedEventAcceptView.as_view(),
        name="calendar-staged-event-accept",
    ),
    path(
        "staged-events/<int:pk>/attendees/",
        StagedCalendarEventAttendeesView.as_view(),
        name="calendar-staged-event-attendees",
    ),
    path(
        "staged-events/<int:pk>/notes/",
        StagedCalendarEventNotesView.as_view(),
        name="calendar-staged-event-notes",
    ),
]
