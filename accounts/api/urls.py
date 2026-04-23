from django.urls import path

from .views import (
    MeAPIView,
    MobileLoginAPIView,
    MobileLogoutAPIView,
    RegisterPushTokenAPIView,
)

urlpatterns = [
    path('me/', MeAPIView.as_view(), name='api-me'),
    path('login/', MobileLoginAPIView.as_view(), name='api-login'),
    path('logout/', MobileLogoutAPIView.as_view(), name='api-logout'),
    path('push-token/', RegisterPushTokenAPIView.as_view(), name='api-push-token'),
]
