from datetime import date, timedelta

from django.db import transaction
from django.db.models import Q, Sum
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response

from apps.accounts.permissions import ModulePermission, module_permission
from apps.audit.models import log
from apps.core.utils import month_end, parse_date, parse_month
from apps.finance.models import Expense, ExpenseCategory, ExpenseSource

from .models import Payroll, PayrollPayment, Staff, WorkLog
from .serializers import (PayrollPaymentSerializer, PayrollSerializer, StaffSerializer, WorkLogBulkSerializer,
                          WorkLogSerializer)

StaffPerm = module_permission("staff")
PayrollPerm = module_permission("payroll")


def staff_on(first, last=None):
    last = last or first
    return Staff.objects.filter(hired_date__lte=last).filter(Q(left_date__isnull=True) | Q(left_date__gte=first))


class StaffViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin,
                   mixins.UpdateModelMixin, viewsets.GenericViewSet):
    module = "staff"
    permission_classes = [ModulePermission]
    serializer_class = StaffSerializer

    def get_queryset(self):
        qs = Staff.objects.select_related("user")
        if self.action == "list":
            state = self.request.query_params.get("state", "active")
            qs = qs.filter(left_date__isnull=state != "left")
        return qs


@api_view(["GET"])
@permission_classes([StaffPerm])
def worklog_day(request):
    d = parse_date(request.query_params.get("date"))
    if not d:
        return Response({"detail": "Sana noto'g'ri."}, status=400)
    logs = {w.staff_id: w for w in WorkLog.objects.filter(date=d)}
    return Response({"date": d, "rows": [
        {"staff": {"id": s.id, "full_name": s.full_name, "position": s.position, "daily_hours": s.daily_hours},
         "log": WorkLogSerializer(logs[s.id]).data if s.id in logs else None}
        for s in staff_on(d)
    ]})


@api_view(["POST"])
@permission_classes([StaffPerm])
def worklog_bulk(request):
    s = WorkLogBulkSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data["date"]
    allowed = set(staff_on(d).values_list("id", flat=True))
    saved = []
    with transaction.atomic():
        for item in s.validated_data["items"]:
            if item["staff"] not in allowed:
                continue
            w, _ = WorkLog.objects.get_or_create(staff_id=item["staff"], date=d, defaults={"status": item["status"]})
            w.status = item["status"]
            w.arrived_at = item.get("arrived_at")
            w.left_at = item.get("left_at")
            w.compute_hours()
            w.save()
            saved.append(WorkLogSerializer(w).data)
    return Response({"saved": saved})


@api_view(["GET"])
@permission_classes([StaffPerm])
def worklog_monthly(request):
    """Ishlangan soat oylikka ta'sir qilmaydi, faqat hisobotda (TZ 5)."""
    m = parse_month(request.query_params.get("month"))
    if not m:
        return Response({"detail": "Oy noto'g'ri."}, status=400)
    end = month_end(m)
    logs = {}
    for w in WorkLog.objects.filter(date__range=(m, end)):
        logs.setdefault(w.staff_id, {})[w.date.day] = {"status": w.status, "hours": float(w.hours)}
    rows = []
    for s in staff_on(m, end):
        days = logs.get(s.id, {})
        rows.append({
            "staff": {"id": s.id, "full_name": s.full_name, "position": s.position},
            "days": {str(k): v for k, v in days.items()},
            "present": sum(1 for v in days.values() if v["status"] == "present"),
            "hours": round(sum(v["hours"] for v in days.values()), 1),
        })
    return Response({"month": m.strftime("%Y-%m"), "days": end.day, "rows": rows})


def ensure_payrolls(month):
    existing = set(Payroll.objects.filter(month=month).values_list("staff_id", flat=True))
    Payroll.objects.bulk_create(
        [Payroll(staff=s, month=month, base_salary=s.salary) for s in staff_on(month, month_end(month)) if s.id not in existing],
        ignore_conflicts=True,
    )


class PayrollViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    module = "payroll"
    permission_classes = [ModulePermission]
    serializer_class = PayrollSerializer

    def get_queryset(self):
        qs = Payroll.objects.select_related("staff").prefetch_related("payments")
        if self.action == "list":
            m = parse_month(self.request.query_params.get("month"))
            if not m:
                return qs.none()
            ensure_payrolls(m)
            qs = qs.filter(month=m)
        return qs

    def perform_update(self, serializer):
        p = serializer.save()
        log(self.request.user, "payroll_change", p,
            f"{p.staff.full_name} {p.month:%m.%Y}: bonus {p.bonus}, jarima {p.penalty} ({p.note})")

    @action(detail=True, methods=["post"])
    def pay(self, request, pk=None):
        """Avans yoki oylik to'lovi. Shu zahoti "Maosh" xarajati yaratiladi (TZ 3.4)."""
        payroll = self.get_object()
        s = PayrollPaymentSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        a, p = payroll.paid_by_type()
        if s.validated_data["amount"] > payroll.total - a - p:
            return Response({"amount": [f"Qolgan summadan ko'p: {payroll.total - a - p} so'm."]}, status=400)
        with transaction.atomic():
            kind_label = dict(PayrollPayment.KIND)[s.validated_data["kind"]]
            exp = Expense.objects.create(
                date=s.validated_data["date"], category=ExpenseCategory.get(ExpenseCategory.SALARY),
                amount=s.validated_data["amount"], method=s.validated_data.get("method", "cash"), source=ExpenseSource.PAYROLL,
                note=f"{payroll.staff.full_name}, {payroll.month:%m.%Y} ({kind_label.lower()})", created_by=request.user,
            )
            pay = s.save(payroll=payroll, expense=exp)
            log(request.user, "payroll_payment", pay,
                f"{payroll.staff.full_name}: {kind_label} {pay.amount} so'm ({payroll.month:%m.%Y})")
        return Response(PayrollSerializer(Payroll.objects.get(pk=payroll.pk)).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["delete"], url_path=r"payments/(?P<payment_id>\d+)")
    def delete_payment(self, request, pk=None, payment_id=None):
        payroll = self.get_object()
        pay = payroll.payments.filter(pk=payment_id).first()
        if not pay:
            return Response(status=404)
        with transaction.atomic():
            log(request.user, "payroll_payment_delete", pay, f"{payroll.staff.full_name}: {pay.amount} so'm to'lov bekor qilindi")
            if pay.expense:
                pay.expense.delete()
            pay.delete()
        return Response(PayrollSerializer(Payroll.objects.get(pk=payroll.pk)).data)


def salary_reminders(today):
    """Oylik kuniga 2 kun qolganda va o'sha kuni (TZ 3.4)."""
    import calendar

    out = []
    month = date(today.year, today.month, 1)
    last_day = calendar.monthrange(today.year, today.month)[1]
    for s in Staff.objects.filter(left_date__isnull=True, hired_date__lte=today):
        pay_date = date(today.year, today.month, min(s.salary_day, last_day))
        days_left = (pay_date - today).days
        if 0 <= days_left <= 2:
            pr = Payroll.objects.filter(staff=s, month=month).first()
            if pr and pr.status == "paid":
                continue
            out.append({"staff": {"id": s.id, "full_name": s.full_name, "position": s.position},
                        "salary": s.salary, "pay_date": pay_date, "days_left": days_left})
    return out


@api_view(["GET"])
@permission_classes([PayrollPerm])
def reminders(request):
    from django.utils import timezone

    return Response(salary_reminders(timezone.localdate()))
