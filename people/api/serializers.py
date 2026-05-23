from rest_framework import serializers

from core.models import JobContext
from people.models import Contact, Interaction


class ContactSerializer(serializers.ModelSerializer):
    context_slug = serializers.SlugRelatedField(
        slug_field="slug",
        queryset=JobContext.objects.all(),
        source="context",
        write_only=True,
        required=False,
        allow_null=True,
    )
    context = serializers.SerializerMethodField(read_only=True)

    def get_context(self, obj):
        if obj.context:
            return {
                "id": obj.context.id,
                "name": obj.context.name,
                "slug": obj.context.slug,
                "color_hex": obj.context.color_hex,
            }
        return None

    class Meta:
        model = Contact
        fields = [
            "id",
            "full_name",
            "handle",
            "description",
            "aliases",
            "email",
            "context",
            "context_slug",
            "relationship_strength",
            "last_contacted_at",
            "is_active",
            "created_by",
            "created_at",
        ]
        read_only_fields = ["id", "created_by", "created_at"]


class FollowUpInteractionSerializer(serializers.ModelSerializer):
    contact_name = serializers.CharField(source="contact.full_name", read_only=True)
    contact_handle = serializers.CharField(source="contact.handle", read_only=True)
    contact_context = serializers.SerializerMethodField(read_only=True)

    def get_contact_context(self, obj):
        ctx = obj.contact.context
        if ctx:
            return {"id": ctx.id, "name": ctx.name, "slug": ctx.slug, "color_hex": ctx.color_hex}
        return None

    class Meta:
        model = Interaction
        fields = [
            "id",
            "contact_name",
            "contact_handle",
            "contact_context",
            "interaction_type",
            "summary",
            "occurred_at",
            "follow_up_at",
            "created_by",
        ]
        read_only_fields = ["id", "created_by"]
