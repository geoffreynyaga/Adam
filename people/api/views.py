from django.db import IntegrityError
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from people.models import Contact, Interaction

from .serializers import ContactSerializer, FollowUpInteractionSerializer


class ContactListCreateView(generics.ListCreateAPIView):
    serializer_class = ContactSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return (
            Contact.objects
            .filter(is_active=True, created_by=self.request.user)
            .select_related('context')
            .order_by('full_name')
        )

    def create(self, request, *args, **kwargs):
        email = (request.data.get('email') or '').strip()
        full_name = (request.data.get('full_name') or '').strip()

        # Dedup is scoped to this user — never return another user's contact.
        owned = Contact.objects.filter(created_by=request.user).select_related('context')

        existing = None
        if email:
            existing = owned.filter(email__iexact=email).first()

        if existing is None and full_name:
            candidate_handle = Contact.compute_handle(full_name)
            if candidate_handle:
                existing = owned.filter(handle=candidate_handle).first()

        if existing:
            data = ContactSerializer(existing, context={'request': request}).data
            data['already_exists'] = True
            return Response(data, status=status.HTTP_200_OK)

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            self.perform_create(serializer)
        except IntegrityError:
            # Race: a concurrent request just created the matching row.
            # Re-look-up scoped to this user; if still nothing, the conflict
            # is from another user's globally-unique handle and we let it
            # surface as a 400.
            candidate_handle = Contact.compute_handle(full_name) if full_name else None
            fallback = (
                owned.filter(handle=candidate_handle).first()
                if candidate_handle else None
            )
            if fallback:
                data = ContactSerializer(fallback, context={'request': request}).data
                data['already_exists'] = True
                return Response(data, status=status.HTTP_200_OK)
            raise

        headers = self.get_success_headers(serializer.data)
        data = dict(serializer.data)
        data['already_exists'] = False
        return Response(data, status=status.HTTP_201_CREATED, headers=headers)

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class ContactRetrieveUpdateView(generics.RetrieveUpdateAPIView):
    serializer_class = ContactSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'patch']

    def get_queryset(self):
        return Contact.objects.filter(created_by=self.request.user).select_related('context')

    def perform_update(self, serializer):
        serializer.save(created_by=self.request.user)


class FollowUpListView(generics.ListAPIView):
    """Interactions that require a follow-up, ordered by follow_up_at (overdue first)."""
    serializer_class = FollowUpInteractionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return (
            Interaction.objects
            .filter(follow_up_required=True, created_by=self.request.user)
            .select_related('contact', 'contact__context')
            .order_by('follow_up_at')
        )
