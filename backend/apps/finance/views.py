from django.db.models import Sum
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from apps.accounts.permissions import ModulePermission, module_permission
from apps.audit.models import log
from apps.core.utils import month_end, parse_month

from .models import Expense, ExpenseCategory, ExpenseSource, FeeInvoice, FeePayment, Income
from .serializers import (ExpenseCategorySerializer, ExpenseSerializer, FeeInvoiceSerializer,
                          FeePaymentSerializer, IncomeSerializer)
from .services import debts, ensure_invoices

Perm = module_permission("finance")


def bad_month():
    return Response({"detail": "Oy noto'g'ri (YYYY-MM)."}, status=400)


@api_view(["GET"])
@permission_classes([Perm])
def fees(request):
    """Oy bo'yicha bolalar to'lovlari: hisob, to'langan, qoldiq."""
    month = parse_month(request.query_params.get("month"))
    if not month:
        return bad_month()
    ensure_invoices(month)
    paid = dict(FeePayment.objects.filter(month=month).values("child").annotate(s=Sum("amount")).values_list("child", "s"))
    rows = []
    for inv in FeeInvoice.objects.filter(month=month).select_related("child"):
        p = paid.get(inv.child_id) or 0
        rows.append({
            "invoice_id": inv.id, "amount": inv.amount, "paid": p, "remaining": max(inv.amount - p, 0),
            "status": "paid" if p >= inv.amount else ("partial" if p else "unpaid"),
            "child": {"id": inv.child_id, "full_name": inv.child.full_name, "is_active": inv.child.is_active,
                      "joined_date": inv.child.joined_date},
        })
    return Response({
        "month": month,
        "rows": rows,
        "total": sum(r["amount"] for r in rows),
        "paid": sum(r["paid"] for r in rows),
    })


class FeeInvoiceViewSet(mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Oy o'rtasida kelgan bolaning summasini qo'lda o'zgartirish."""

    module = "finance"
    permission_classes = [ModulePermission]
    serializer_class = FeeInvoiceSerializer
    queryset = FeeInvoice.objects.all()

    def perform_update(self, serializer):
        old = serializer.instance.amount
        inv = serializer.save()
        log(self.request.user, "invoice_change", inv,
            f"{inv.child.full_name} {inv.month:%m.%Y} hisobi: {old} -> {inv.amount} so'm")


class FeePaymentViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    module = "finance"
    permission_classes = [ModulePermission]
    serializer_class = FeePaymentSerializer

    def get_queryset(self):
        qs = FeePayment.objects.select_related("child", "created_by")
        p = self.request.query_params
        if p.get("child"):
            qs = qs.filter(child_id=p["child"])
        if p.get("month"):
            m = parse_month(p["month"])
            qs = qs.filter(date__range=(m, month_end(m))) if m else qs.none()
        return qs

    def perform_create(self, serializer):
        pay = serializer.save(created_by=self.request.user)
        ensure_invoices(pay.month)
        log(self.request.user, "fee_payment", pay,
            f"{pay.child.full_name}: {pay.amount} so'm to'lov ({pay.month:%m.%Y} uchun)",
            {"amount": pay.amount, "method": pay.method})

    def perform_destroy(self, instance):
        log(self.request.user, "fee_payment_delete", instance,
            f"{instance.child.full_name}: {instance.amount} so'm to'lov o'chirildi")
        instance.delete()


@api_view(["GET"])
@permission_classes([Perm])
def debtors(request):
    month = parse_month(request.query_params.get("month"))
    if not month:
        return bad_month()
    ensure_invoices(month)
    rows = debts(month)
    return Response({"rows": rows, "total": sum(r["debt"] for r in rows)})


class IncomeViewSet(viewsets.ModelViewSet):
    module = "finance"
    permission_classes = [ModulePermission]
    serializer_class = IncomeSerializer

    def get_queryset(self):
        m = parse_month(self.request.query_params.get("month"))
        return Income.objects.filter(date__range=(m, month_end(m))) if m else Income.objects.none()

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class ExpenseCategoryViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    module = "finance"
    permission_classes = [ModulePermission]
    serializer_class = ExpenseCategorySerializer
    queryset = ExpenseCategory.objects.all()
    pagination_class = None


class ExpenseViewSet(viewsets.ModelViewSet):
    module = "finance"
    permission_classes = [ModulePermission]
    serializer_class = ExpenseSerializer

    def get_queryset(self):
        m = parse_month(self.request.query_params.get("month"))
        qs = Expense.objects.select_related("category")
        if self.action == "list":
            qs = qs.filter(date__range=(m, month_end(m))) if m else qs.none()
            if self.request.query_params.get("category"):
                qs = qs.filter(category_id=self.request.query_params["category"])
        return qs

    def perform_create(self, serializer):
        e = serializer.save(created_by=self.request.user)
        log(self.request.user, "expense", e, f"Xarajat: {e.category.name}, {e.amount} so'm")

    def _auto_guard(self, obj):
        if obj.source != ExpenseSource.MANUAL:
            return Response({"detail": "Bu xarajat avtomatik yaratilgan (oylik yoki masalliq). Uni o'sha bo'limda o'zgartiring."},
                            status=status.HTTP_400_BAD_REQUEST)

    def update(self, request, *args, **kwargs):
        return self._auto_guard(self.get_object()) or super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        if r := self._auto_guard(obj):
            return r
        log(request.user, "expense_delete", obj, f"Xarajat o'chirildi: {obj.category.name}, {obj.amount} so'm")
        return super().destroy(request, *args, **kwargs)


def profit_data(month):
    end = month_end(month)
    fees_in = FeePayment.objects.filter(date__range=(month, end)).aggregate(s=Sum("amount"))["s"] or 0
    other = Income.objects.filter(date__range=(month, end)).aggregate(s=Sum("amount"))["s"] or 0
    exp_rows = list(Expense.objects.filter(date__range=(month, end)).values("category__name").annotate(s=Sum("amount")).order_by("-s"))
    expenses = sum(r["s"] for r in exp_rows)
    return {
        "month": month,
        "fee_income": fees_in,
        "other_income": other,
        "income": fees_in + other,
        "expenses": expenses,
        "by_category": [{"category": r["category__name"], "amount": r["s"]} for r in exp_rows],
        "profit": fees_in + other - expenses,
    }


@api_view(["GET"])
@permission_classes([Perm])
def profit(request):
    """Sof foyda (oy) = tushgan kirim − barcha xarajatlar (TZ 5)."""
    month = parse_month(request.query_params.get("month"))
    if not month:
        return bad_month()
    return Response(profit_data(month))
