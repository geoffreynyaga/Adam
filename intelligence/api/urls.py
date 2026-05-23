from django.urls import path

from .briefing_views import BriefingListView, TodayBriefingView

urlpatterns = [
    path("briefing/today/", TodayBriefingView.as_view(), name="briefing-today"),
    path("briefings/latest/", TodayBriefingView.as_view(), name="briefings-latest"),
    path("briefings/", BriefingListView.as_view(), name="briefings-list"),
]
