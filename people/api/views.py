from rest_framework import generics
from rest_framework.permissions import IsAuthenticated

from people.models import Contact, Interaction, Organisation

from .serializers import ContactSerializer, FollowUpInteractionSerializer, OrganisationSerializer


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

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class OrganisationListCreateView(generics.ListCreateAPIView):
    serializer_class = OrganisationSerializer
    permission_classes = [IsAuthenticated]
    queryset = Organisation.objects.all().order_by('name')

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class FollowUpListView(generics.ListAPIView):
    """Interactions that require a follow-up, ordered by follow_up_at (overdue first)."""
    serializer_class = FollowUpInteractionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return (
            Interaction.objects
            .filter(follow_up_required=True)
            .select_related('contact', 'contact__organisation')
            .order_by('follow_up_at')
        )
