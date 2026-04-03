from django.urls import path

from .views import  ContactListCreateView, OrganisationListCreateView

urlpatterns = [
    path('contacts/', ContactListCreateView.as_view(), name='contact-list'),
    path('organisations/', OrganisationListCreateView.as_view(), name='organisation-list'),
]
