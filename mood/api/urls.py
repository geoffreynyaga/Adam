from django.urls import path

from .views import MoodAggregatesView, MoodListCreateView, MoodTimelineView

urlpatterns = [
    path('', MoodListCreateView.as_view(), name='mood-list-create'),
    path('timeline/', MoodTimelineView.as_view(), name='mood-timeline'),
    path('aggregates/', MoodAggregatesView.as_view(), name='mood-aggregates'),
]
