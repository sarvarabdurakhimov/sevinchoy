import calendar
from datetime import date as date_cls

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from apps.accounts.permissions import module_permission
from apps.children.models import Child

from apps.telegram_bot.services import notify_arrived

from .models import Attendance, AttendanceStatus
from .serializers import AttendanceSerializer, BulkAttendanceSerializer

Perm = module_permission("attendance")


def parse_date(value):
    if not value:
        return timezone.localdate()
    try:
        return date_cls.fromisoformat(value)
    except ValueError:
        return None


def children_on(day):
    """Shu kuni bog'chada ro'yxatda bo'lgan bolalar."""
    return Child.objects.filter(joined_date__lte=day).filter(Q(left_date__isnull=True) | Q(left_date__gte=day))


def child_brief(c):
    return {"id": c.id, "full_name": c.full_name, "gender": c.gender}


@api_view(["GET"])
@permission_classes([Perm])
def day(request):
    """Kunlik ro'yxat: barcha bolalar va ularning yozuvi (kim belgilagani bilan)."""
    d = parse_date(request.query_params.get("date"))
    if not d:
        return Response({"detail": "Sana noto'g'ri."}, status=400)
    from apps.arizalar.models import absence_requests_on

    records = {a.child_id: a for a in Attendance.objects.filter(date=d).select_related("marked_by")}
    reqs = absence_requests_on(d)
    rows = [
        {"child": {**child_brief(c), "allergies": c.allergies},
         "record": AttendanceSerializer(records[c.id]).data if c.id in records else None,
         "request": {"id": reqs[c.id].id, "reason": reqs[c.id].reason, "reason_display": reqs[c.id].get_reason_display(),
                     "text": reqs[c.id].text} if c.id in reqs else None}
        for c in children_on(d)
    ]
    return Response({"date": d, "rows": rows})


@api_view(["POST"])
@permission_classes([Perm])
def bulk_save(request):
    """Faqat o'zgartirilgan bolalar yuboriladi.

    Agar bazadagi yozuv mijoz ko'rgan versiyadan keyin boshqa birov tomonidan o'zgargan bo'lsa,
    u ustidan yozilmaydi — `conflicts` ro'yxatida qaytariladi.
    """
    s = BulkAttendanceSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    d = s.validated_data["date"]
    if d > timezone.localdate():
        return Response({"detail": "Kelajakdagi sana uchun davomat belgilanmaydi."}, status=400)

    allowed = set(children_on(d).values_list("id", flat=True))
    saved, conflicts, errors = [], [], []
    with transaction.atomic():
        for item in s.validated_data["items"]:
            child_id = item.pop("child")
            version = item.pop("version", None)
            if child_id not in allowed:
                errors.append({"child": child_id, "detail": "Bola shu kuni ro'yxatda yo'q."})
                continue
            existing = Attendance.objects.select_for_update().filter(child_id=child_id, date=d).first()
            if existing and (version is None or existing.updated_at != version):
                conflicts.append(AttendanceSerializer(existing).data)
                continue
            obj = existing or Attendance(child_id=child_id, date=d)
            was_present = bool(existing and existing.status == AttendanceStatus.PRESENT)
            for k, v in item.items():
                setattr(obj, k, v)
            obj.clean_for_status()
            if obj.status == AttendanceStatus.PRESENT and not obj.arrived_at and d == timezone.localdate():
                obj.arrived_at = timezone.localtime().time().replace(second=0, microsecond=0)
            obj.marked_by = request.user
            obj.save()
            saved.append(AttendanceSerializer(obj).data)
            if not was_present:
                notify_arrived(obj)  # "yetib keldi" xabari navbatga (TZ 3.8)
    code = status.HTTP_409_CONFLICT if conflicts and not saved else status.HTTP_200_OK
    return Response({"saved": saved, "conflicts": conflicts, "errors": errors}, status=code)


@api_view(["GET"])
@permission_classes([Perm])
def report(request):
    """Kunlik hisobot (TZ 3.3)."""
    d = parse_date(request.query_params.get("date"))
    if not d:
        return Response({"detail": "Sana noto'g'ri."}, status=400)
    kids = list(children_on(d))
    records = {a.child_id: a for a in Attendance.objects.filter(date=d).select_related("marked_by")}
    present = [c for c in kids if c.id in records and records[c.id].status == AttendanceStatus.PRESENT]
    absent = [c for c in kids if c.id in records and records[c.id].status == AttendanceStatus.ABSENT]
    unmarked = [c for c in kids if c.id not in records]

    def meal_stats(field):
        out = {"full": 0, "partial": 0, "none": 0}
        for c in present:
            v = getattr(records[c.id], field)
            if v in out:
                out[v] += 1
        return out

    return Response({
        "date": d,
        "total": len(kids),
        "present_count": len(present),
        "absent_count": len(absent),
        "unmarked_count": len(unmarked),
        "meals": {f: meal_stats(f) for f in ("breakfast", "lunch", "snack")},
        "present": [{"child": child_brief(c), "record": AttendanceSerializer(records[c.id]).data} for c in present],
        "absent": [{"child": child_brief(c), "record": AttendanceSerializer(records[c.id]).data} for c in absent],
        "unmarked": [child_brief(c) for c in unmarked],
    })


@api_view(["GET"])
@permission_classes([Perm])
def monthly(request):
    """Oylik jadval: bolalar x kunlar."""
    month = request.query_params.get("month")
    try:
        year, mon = (int(x) for x in month.split("-")) if month else (timezone.localdate().year, timezone.localdate().month)
        first = date_cls(year, mon, 1)
    except (ValueError, TypeError):
        return Response({"detail": "Oy noto'g'ri (YYYY-MM)."}, status=400)
    days_in = calendar.monthrange(year, mon)[1]
    last = date_cls(year, mon, days_in)

    kids = Child.objects.filter(joined_date__lte=last).filter(Q(left_date__isnull=True) | Q(left_date__gte=first))
    marks = {}
    for a in Attendance.objects.filter(date__range=(first, last)).values("child_id", "date", "status"):
        marks.setdefault(a["child_id"], {})[a["date"].day] = a["status"]

    rows = []
    for c in kids:
        m = marks.get(c.id, {})
        rows.append({
            "child": child_brief(c),
            "days": {str(k): v for k, v in m.items()},
            "present": sum(1 for v in m.values() if v == AttendanceStatus.PRESENT),
            "absent": sum(1 for v in m.values() if v == AttendanceStatus.ABSENT),
        })
    return Response({"month": f"{year:04d}-{mon:02d}", "days": days_in, "rows": rows})
