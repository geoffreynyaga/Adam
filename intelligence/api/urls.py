from django.urls import path

from .briefing_views import TodayBriefingView

urlpatterns = [
    path('briefing/today/', TodayBriefingView.as_view(), name='briefing-today'),
]
