from rest_framework import serializers

from .models import Attendance


class AttendanceSerializer(serializers.ModelSerializer):
    marked_by_name = serializers.CharField(source="marked_by.full_name", read_only=True, default=None)
    version = serializers.DateTimeField(source="updated_at", read_only=True)

    class Meta:
        model = Attendance
        fields = [
            "id", "child", "date", "status", "source", "arrived_at", "left_at",
            "breakfast", "lunch", "snack", "behavior", "activities", "summary", "note", "absence_reason",
            "marked_by", "marked_by_name", "version",
        ]
        read_only_fields = ["source", "marked_by"]


class AttendanceItemSerializer(serializers.Serializer):
    """Bulk saqlash uchun bitta bola. `version` — mijoz ko'rgan oxirgi updated_at (yoki null)."""

    child = serializers.IntegerField()
    version = serializers.DateTimeField(allow_null=True, required=False)
    status = serializers.ChoiceField(choices=Attendance._meta.get_field("status").choices)
    arrived_at = serializers.TimeField(allow_null=True, required=False)
    left_at = serializers.TimeField(allow_null=True, required=False)
    breakfast = serializers.CharField(allow_blank=True, required=False)
    lunch = serializers.CharField(allow_blank=True, required=False)
    snack = serializers.CharField(allow_blank=True, required=False)
    behavior = serializers.CharField(allow_blank=True, required=False)
    activities = serializers.CharField(allow_blank=True, required=False)
    summary = serializers.CharField(allow_blank=True, required=False)
    note = serializers.CharField(allow_blank=True, required=False)
    absence_reason = serializers.CharField(allow_blank=True, required=False)

    def validate(self, attrs):
        for f in ("breakfast", "lunch", "snack", "behavior", "absence_reason"):
            choices = [c[0] for c in Attendance._meta.get_field(f).choices] + [""]
            if attrs.get(f, "") not in choices:
                raise serializers.ValidationError({f: "Noto'g'ri qiymat."})
        a, l = attrs.get("arrived_at"), attrs.get("left_at")
        if a and l and l < a:
            raise serializers.ValidationError({"left_at": "Ketgan vaqt kelgan vaqtdan oldin bo'lishi mumkin emas."})
        return attrs


class BulkAttendanceSerializer(serializers.Serializer):
    date = serializers.DateField()
    items = AttendanceItemSerializer(many=True)
