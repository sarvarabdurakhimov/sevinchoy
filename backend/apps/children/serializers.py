from rest_framework import serializers

from .models import Child, ParentLink


class ParentLinkSerializer(serializers.ModelSerializer):
    class Meta:
        model = ParentLink
        fields = ["id", "name", "phone", "linked_at"]


class ChildSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    is_active = serializers.BooleanField(read_only=True)
    gender_display = serializers.CharField(source="get_gender_display", read_only=True)

    class Meta:
        model = Child
        fields = [
            "id", "first_name", "last_name", "full_name", "birth_date", "gender", "gender_display",
            "parent_name", "phone", "address", "monthly_fee", "joined_date",
            "left_date", "left_reason", "is_active", "note", "allergies", "health_notes",
        ]
        # Chiqarish alohida amal orqali (TZ 3.1)
        read_only_fields = ["left_date", "left_reason"]

    def validate(self, attrs):
        birth = attrs.get("birth_date", getattr(self.instance, "birth_date", None))
        joined = attrs.get("joined_date", getattr(self.instance, "joined_date", None))
        if birth and joined and joined < birth:
            raise serializers.ValidationError({"joined_date": "Kelgan sana tug'ilgan sanadan oldin bo'lishi mumkin emas."})
        return attrs


class ChildDetailSerializer(ChildSerializer):
    parent_links = ParentLinkSerializer(many=True, read_only=True)

    class Meta(ChildSerializer.Meta):
        fields = ChildSerializer.Meta.fields + ["parent_links"]


class ChildLeaveSerializer(serializers.Serializer):
    left_date = serializers.DateField()
    left_reason = serializers.CharField(max_length=300)
