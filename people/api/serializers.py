from rest_framework import serializers

from people.models import Contact, Organisation


class OrganisationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organisation
        fields = ['id', 'name', 'colour', 'job_context']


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
            'created_at',
        ]
        read_only_fields = ['id', 'created_at']
