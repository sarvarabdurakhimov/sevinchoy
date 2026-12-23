from datetime import date

from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import api_view
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from apps.accounts.permissions import ModulePermission, access
from apps.attendance.models import Attendance, AttendanceStatus
from apps.children.models import Child

from .models import KindergartenSettings, ScheduleItem
from .serializers import SettingsSerializer


@api_view(["GET", "PATCH"])
def settings_view(request):
    """Hamma o'qiy oladi (bog'cha nomi sarlavhada kerak), faqat direktor o'zgartiradi."""
    obj = KindergartenSettings.load()
    if request.method not in SAFE_METHODS:
        if access(request.user, "settings") != "rw":
            return Response({"detail": "Bu bo'limga ruxsatingiz yo'q."}, status=403)
        s = SettingsSerializer(obj, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(s.data)
    return Response(SettingsSerializer(obj).data)


@api_view(["GET"])
def dashboard(request):
    """TZ 3.10: bosh sahifa, roliga qarab. Har bir blok faqat o'sha bo'limga huquqi borlarga."""
    from apps.finance.services import debts, ensure_invoices
    from apps.finance.views import profit_data
    from apps.kitchen.models import Ingredient, MealCooked, MenuItem
    from apps.kitchen.views import allergies_on, staff_eating_count
    from apps.staff.views import salary_reminders

    u = request.user
    today = timezone.localdate()
    month = date(today.year, today.month, 1)
    data = {"date": today, "role": u.role}

    if access(u, "attendance") or access(u, "children") or access(u, "kitchen"):
        active = Child.objects.active()
        total = active.count()
        recs = Attendance.objects.filter(date=today, child__in=active)
        present = recs.filter(status=AttendanceStatus.PRESENT).count()
        absent = recs.filter(status=AttendanceStatus.ABSENT).count()
        data["children"] = {"total": total, "present": present, "absent": absent, "unmarked": total - present - absent}

    if access(u, "staff"):
        from apps.staff.models import Staff, WorkLog

        staff = Staff.objects.filter(left_date__isnull=True)
        data["staff_today"] = {
            "total": staff.count(),
            "present": WorkLog.objects.filter(date=today, staff__in=staff, status="present").count(),
        }

    if access(u, "finance"):
        ensure_invoices(month)
        p = profit_data(month)
        d = debts(month)
        data["finance"] = {
            "income": p["income"], "expenses": p["expenses"], "profit": p["profit"],
            "debt_total": sum(x["debt"] for x in d), "debtors_count": len(d), "top_debtors": d[:5],
        }

    if access(u, "payroll"):
        data["salary_reminders"] = salary_reminders(today)

    if access(u, "kitchen"):
        low = [i for i in Ingredient.objects.all() if i.stock <= i.min_stock]
        data["kitchen"] = {
            "staff_eating": staff_eating_count(today),
            "low_stock": [{"id": i.id, "name": i.name, "unit": i.unit, "stock": str(i.stock.normalize()),
                           "min_stock": str(i.min_stock.normalize())} for i in low],
            "cooked": list(MealCooked.objects.filter(date=today).values_list("dish_id", flat=True)),
            "allergies": allergies_on(today),
        }

    if access(u, "menu"):
        data["menu"] = [{"meal_time": m.meal_time, "dish": m.dish_id, "dish_name": m.dish.name}
                        for m in MenuItem.objects.filter(date=today).select_related("dish")]
    return Response(data)


class ScheduleSerializer(serializers.ModelSerializer):
    class Meta:
        model = ScheduleItem
        fields = ["id", "start", "end", "title"]

    def validate(self, attrs):
        s, e = attrs.get("start", getattr(self.instance, "start", None)), attrs.get("end", getattr(self.instance, "end", None))
        if s and e and e <= s:
            raise serializers.ValidationError({"end": "Tugash vaqti boshlanishdan keyin bo'lsin."})
        return attrs


class ScheduleViewSet(viewsets.ModelViewSet):
    module = "schedule"
    permission_classes = [ModulePermission]
    serializer_class = ScheduleSerializer
    queryset = ScheduleItem.objects.all()
    pagination_class = None


@api_view(["GET"])
def notifications(request):
    """Qo'ng'iroqcha: har bir rolga o'ziga tegishli eslatmalar. level: red | amber | blue."""
    from apps.arizalar.models import ParentRequest
    from apps.finance.services import debts, ensure_invoices
    from apps.kitchen.models import Ingredient
    from apps.staff.views import salary_reminders

    u = request.user
    now = timezone.localtime()
    today = now.date()
    items = []

    if access(u, "requests"):
        n = ParentRequest.objects.filter(status=ParentRequest.Status.NEW).count()
        if n:
            items.append({"key": "requests", "level": "red", "text": f"{n} ta yangi ariza", "href": "/arizalar"})

    if access(u, "attendance") == "rw" and now.hour >= 10 and today.weekday() < 5:
        active = Child.objects.active().filter(joined_date__lte=today)
        unmarked = active.count() - Attendance.objects.filter(date=today, child__in=active).count()
        if unmarked > 0:
            items.append({"key": "attendance", "level": "amber", "text": f"{unmarked} ta bola davomatda belgilanmagan",
                          "href": "/davomat" if u.role == "teacher" else "/davomat/hisobot"})

    if access(u, "finance"):
        s = KindergartenSettings.load()
        month = date(today.year, today.month, 1)
        ensure_invoices(month)
        # To'lov muddati o'tgan bo'lsa — joriy oy ham qarz hisoblanadi, aks holda o'tgan oygacha
        until = month if today.day > s.fee_due_day else date(today.year - (today.month == 1), (today.month - 2) % 12 + 1, 1)
        d = debts(until)
        if d:
            total = sum(x["debt"] for x in d)
            items.append({"key": "debts", "level": "red", "text": f"{len(d)} ta qarzdor: {total:,} so'm".replace(",", " "),
                          "href": "/moliya" if u.role == "director" else "/moliya/qarzdorlar"})

    if access(u, "payroll"):
        for r in salary_reminders(today):
            when = "bugun" if r["days_left"] == 0 else f"{r['days_left']} kundan keyin"
            items.append({"key": f"salary-{r['staff']['id']}", "level": "blue", "text": f"{r['staff']['full_name']}: oylik {when}",
                          "href": "/oyliklar"})

    if access(u, "kitchen") == "rw":
        low = [i.name for i in Ingredient.objects.all() if i.stock <= i.min_stock]
        if low:
            items.append({"key": "stock", "level": "amber", "text": f"Omborda kam: {', '.join(low[:4])}{'…' if len(low) > 4 else ''}",
                          "href": "/oshxona/ombor"})

    return Response({"items": items, "count": len(items)})


@api_view(["GET"])
def stats(request):
    """Statistika: oxirgi N oy — kirim, xarajat, foyda, davomat foizi, bolalar soni."""
    from django.db.models import Count, Q, Sum

    from apps.finance.models import Expense, FeePayment, Income

    if not access(request.user, "stats"):
        return Response({"detail": "Bu bo'limga ruxsatingiz yo'q."}, status=403)
    try:
        n = max(3, min(24, int(request.query_params.get("months", 12))))
    except ValueError:
        n = 12
    today = timezone.localdate()
    months = []
    y, m = today.year, today.month
    for _ in range(n):
        months.append(date(y, m, 1))
        y, m = (y - 1, 12) if m == 1 else (y, m - 1)
    months.reverse()
    start = months[0]

    def by_month(qs, field="date"):
        out = {}
        for d, amount in qs.filter(**{f"{field}__gte": start}).values_list(field, "amount"):
            k = date(d.year, d.month, 1)
            out[k] = out.get(k, 0) + amount
        return out

    fees, other, exp = by_month(FeePayment.objects.all()), by_month(Income.objects.all()), by_month(Expense.objects.all())
    att = {}
    for d, st in Attendance.objects.filter(date__gte=start).values_list("date", "status"):
        k = date(d.year, d.month, 1)
        a = att.setdefault(k, [0, 0])
        a[0 if st == AttendanceStatus.PRESENT else 1] += 1

    from apps.core.utils import month_end

    rows = []
    for k in months:
        end = month_end(k)
        kids = Child.objects.filter(joined_date__lte=end).filter(Q(left_date__isnull=True) | Q(left_date__gte=k)).count()
        p, a = att.get(k, [0, 0])
        income = fees.get(k, 0) + other.get(k, 0)
        rows.append({"month": k.strftime("%Y-%m"), "income": income, "fees": fees.get(k, 0), "expenses": exp.get(k, 0),
                     "profit": income - exp.get(k, 0), "children": kids,
                     "attendance": round(p * 100 / (p + a)) if p + a else None})

    exp_by_cat = list(Expense.objects.filter(date__gte=months[-1]).values("category__name").annotate(s=Sum("amount")).order_by("-s"))
    return Response({"months": rows, "expense_categories": [{"name": e["category__name"] or "—", "amount": e["s"]} for e in exp_by_cat]})
