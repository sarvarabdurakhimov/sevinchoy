from rest_framework import serializers

from .models import Expense, ExpenseCategory, FeeInvoice, FeePayment, Income


class FirstOfMonthField(serializers.DateField):
    """'2026-12' yoki '2026-12-15' -> 2026-12-01"""

    def to_internal_value(self, value):
        if isinstance(value, str) and len(value) == 7:
            value += "-01"
        return super().to_internal_value(value).replace(day=1)


class FeeInvoiceSerializer(serializers.ModelSerializer):
    class Meta:
        model = FeeInvoice
        fields = ["id", "child", "month", "amount"]
        read_only_fields = ["child", "month"]


class FeePaymentSerializer(serializers.ModelSerializer):
    month = FirstOfMonthField()
    child_name = serializers.CharField(source="child.full_name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default=None)

    class Meta:
        model = FeePayment
        fields = ["id", "child", "child_name", "month", "amount", "date", "method", "note", "created_by_name"]

    def validate_amount(self, v):
        if v <= 0:
            raise serializers.ValidationError("Summa 0 dan katta bo'lishi kerak.")
        return v


class IncomeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Income
        fields = ["id", "date", "category", "amount", "note"]


class ExpenseCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ExpenseCategory
        fields = ["id", "name"]


class ExpenseSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    source_display = serializers.CharField(source="get_source_display", read_only=True)

    class Meta:
        model = Expense
        fields = ["id", "date", "category", "category_name", "amount", "method", "note", "source", "source_display"]
        read_only_fields = ["source"]

    def validate_amount(self, v):
        if v <= 0:
            raise serializers.ValidationError("Summa 0 dan katta bo'lishi kerak.")
        return v
