from rest_framework import serializers

from people.models import Contact, Interaction, Organisation


class OrganisationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organisation
        fields = ['id', 'name', 'colour', 'job_context', 'created_by']
        read_only_fields = ['id', 'created_by']


class ContactSerializer(serializers.ModelSerializer):
    organisation = OrganisationSerializer(read_only=True)
    organisation_id = serializers.PrimaryKeyRelatedField(
        queryset=Organisation.objects.all(),
        source='organisation',
        write_only=True,
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Contact
        fields = [
            'id',
            'full_name',
            'handle',
            'organisation',
            'organisation_id',
            'relationship_strength',
            'last_contacted_at',
            'is_active',
            'created_by',
            'created_at',
        ]
        read_only_fields = ['id', 'created_by', 'created_at']


class FollowUpInteractionSerializer(serializers.ModelSerializer):
    contact_name = serializers.CharField(source='contact.full_name', read_only=True)
    contact_handle = serializers.CharField(source='contact.handle', read_only=True)
    organisation = OrganisationSerializer(source='contact.organisation', read_only=True)

    class Meta:
        model = Interaction
        fields = [
            'id',
            'contact_name',
            'contact_handle',
            'organisation',
            'interaction_type',
            'summary',
            'occurred_at',
            'follow_up_at',
            'created_by',
        ]
        read_only_fields = ['id', 'created_by']
