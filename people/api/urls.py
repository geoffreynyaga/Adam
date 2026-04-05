from django.urls import path

from .views import ContactListCreateView, FollowUpListView

urlpatterns = [
    path('contacts/', ContactListCreateView.as_view(), name='contact-list'),
    path('follow-ups/', FollowUpListView.as_view(), name='follow-up-list'),
]
