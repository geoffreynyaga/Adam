from rest_framework import generics
from rest_framework.permissions import IsAuthenticated

from people.models import Contact, Organisation

from .serializers import ContactSerializer, OrganisationSerializer


class ContactListCreateView(generics.ListCreateAPIView):
    serializer_class = ContactSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return (
            Contact.objects
            .filter(is_active=True)
            .select_related('organisation')
            .order_by('full_name')
        )

class OrganisationListCreateView(generics.ListCreateAPIView):
    serializer_class = OrganisationSerializer
    permission_classes = [IsAuthenticated]
    queryset = Organisation.objects.all().order_by('name')
