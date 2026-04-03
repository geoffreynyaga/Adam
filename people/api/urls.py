from django.urls import path

from .views import ContactListCreateView, FollowUpListView, OrganisationListCreateView

urlpatterns = [
    path('contacts/', ContactListCreateView.as_view(), name='contact-list'),
    path('organisations/', OrganisationListCreateView.as_view(), name='organisation-list'),
    path('follow-ups/', FollowUpListView.as_view(), name='follow-up-list'),
]
