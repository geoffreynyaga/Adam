from django.urls import path

from .views import (
    DistractionCreateView,
    FocusSessionEndView,
    FocusSessionListCreateView,
    FocusSessionPatchNotesView,
    ParseSessionTextView,
    RemainingMinutesView,
)

urlpatterns = [
    path("sessions/", FocusSessionListCreateView.as_view(), name="focus-session-list-create"),
    path("sessions/remaining/", RemainingMinutesView.as_view(), name="focus-session-remaining"),
    path("sessions/<int:pk>/end/", FocusSessionEndView.as_view(), name="focus-session-end"),
    path(
        "sessions/<int:pk>/distractions/",
        DistractionCreateView.as_view(),
        name="focus-distraction-create",
    ),
    path(
        "sessions/<int:pk>/notes/", FocusSessionPatchNotesView.as_view(), name="focus-session-notes"
    ),
    path(
        "sessions/<int:pk>/parse-text/",
        ParseSessionTextView.as_view(),
        name="focus-session-parse-text",
    ),
]
