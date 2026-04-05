from django.urls import path

from .views import JobContextListAPIView

urlpatterns = [
    path('job-contexts/', JobContextListAPIView.as_view(), name='job-contexts-list'),
]
