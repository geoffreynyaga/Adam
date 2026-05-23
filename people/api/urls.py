from django.urls import path

from .views import ContactListCreateView, ContactRetrieveUpdateView, FollowUpListView

urlpatterns = [
    path("contacts/", ContactListCreateView.as_view(), name="contact-list"),
    path("contacts/<uuid:pk>/", ContactRetrieveUpdateView.as_view(), name="contact-detail"),
    path("follow-ups/", FollowUpListView.as_view(), name="follow-up-list"),
]
