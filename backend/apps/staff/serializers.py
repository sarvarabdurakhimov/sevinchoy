from rest_framework import serializers

from .models import Payroll, PayrollPayment, Staff, WorkLog


class StaffSerializer(serializers.ModelSerializer):
    is_active = serializers.BooleanField(read_only=True)
    username = serializers.CharField(source="user.username", read_only=True, default=None)

    class Meta:
        model = Staff
        fields = ["id", "full_name", "position", "phone", "user", "username", "salary", "salary_day", "daily_hours",
                  "eats_at_kindergarten", "hired_date", "left_date", "is_active"]

    def validate_salary_day(self, v):
        if not 1 <= v <= 31:
            raise serializers.ValidationError("1 dan 31 gacha bo'lishi kerak.")
        return v


class WorkLogItemSerializer(serializers.Serializer):
    staff = serializers.IntegerField()
    status = serializers.ChoiceField(choices=WorkLog._meta.get_field("status").choices)
    arrived_at = serializers.TimeField(allow_null=True, required=False)
    left_at = serializers.TimeField(allow_null=True, required=False)


class WorkLogBulkSerializer(serializers.Serializer):
    date = serializers.DateField()
    items = WorkLogItemSerializer(many=True)


class WorkLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkLog
        fields = ["id", "staff", "date", "status", "arrived_at", "left_at", "hours"]


class PayrollPaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = PayrollPayment
        fields = ["id", "kind", "date", "amount", "method"]

    def validate_amount(self, v):
        if v <= 0:
            raise serializers.ValidationError("Summa 0 dan katta bo'lishi kerak.")
        return v


class PayrollSerializer(serializers.ModelSerializer):
    staff_name = serializers.CharField(source="staff.full_name", read_only=True)
    position = serializers.CharField(source="staff.position", read_only=True)
    salary_day = serializers.IntegerField(source="staff.salary_day", read_only=True)
    total = serializers.IntegerField(read_only=True)
    advance = serializers.SerializerMethodField()
    paid_salary = serializers.SerializerMethodField()
    remaining = serializers.SerializerMethodField()
    status = serializers.CharField(read_only=True)
    payments = PayrollPaymentSerializer(many=True, read_only=True)

    class Meta:
        model = Payroll
        fields = ["id", "staff", "staff_name", "position", "salary_day", "month", "base_salary", "bonus", "penalty",
                  "note", "total", "advance", "paid_salary", "remaining", "status", "payments"]
        read_only_fields = ["staff", "month", "base_salary"]

    def get_advance(self, o):
        return o.paid_by_type()[0]

    def get_paid_salary(self, o):
        return o.paid_by_type()[1]

    def get_remaining(self, o):
        """Xodim oyligi = oylik + bonus − jarima − avans (TZ 5); qolgani — hali to'lanmagan qismi."""
        a, s = o.paid_by_type()
        return o.total - a - s

    def validate(self, attrs):
        base = self.instance.base_salary if self.instance else 0
        bonus = attrs.get("bonus", getattr(self.instance, "bonus", 0))
        penalty = attrs.get("penalty", getattr(self.instance, "penalty", 0))
        if penalty > base + bonus:
            raise serializers.ValidationError({"penalty": "Jarima oylik va bonusdan katta bo'lishi mumkin emas."})
        if (attrs.get("bonus") or attrs.get("penalty")) and not attrs.get("note", getattr(self.instance, "note", "")):
            raise serializers.ValidationError({"note": "Bonus yoki jarima izoh bilan kiritiladi."})
        return attrs
