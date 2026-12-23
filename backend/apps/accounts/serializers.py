from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import User
from .permissions import PERMISSIONS


class UserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, min_length=6)
    full_name = serializers.CharField(read_only=True)
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    locked = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "username", "password", "first_name", "last_name", "full_name",
            "phone", "role", "role_display", "is_active", "locked", "date_joined",
        ]
        read_only_fields = ["date_joined"]

    def get_locked(self, obj):
        from django.utils import timezone

        return bool(obj.locked_until and obj.locked_until > timezone.now())

    def validate(self, attrs):
        if not self.instance and not attrs.get("password"):
            raise serializers.ValidationError({"password": "Parol kiritilishi shart."})
        if attrs.get("password"):
            validate_password(attrs["password"])
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for k, v in validated_data.items():
            setattr(instance, k, v)
        if password:
            instance.set_password(password)
            instance.failed_attempts = 0
            instance.locked_until = None
        instance.save()
        return instance


class MeSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    permissions = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "first_name", "last_name", "full_name", "phone", "role", "role_display", "permissions"]

    def get_permissions(self, obj):
        return {m: roles[obj.role] for m, roles in PERMISSIONS.items() if obj.role in roles}
