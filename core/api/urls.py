from django.urls import path

from .views import CoreSettingsAPIView, JobContextListAPIView

urlpatterns = [
    path("job-contexts/", JobContextListAPIView.as_view(), name="job-contexts-list"),
    path("settings/", CoreSettingsAPIView.as_view(), name="core-settings"),
]
