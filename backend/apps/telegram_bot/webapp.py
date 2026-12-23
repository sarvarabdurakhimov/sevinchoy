"""Telegram Mini App uchun API (ota-onalar). Login yo'q: Telegram initData imzosi tekshiriladi."""

import hashlib
import hmac
import json
import time
from datetime import date
from urllib.parse import parse_qsl

from django.conf import settings
from django.db.models import Q, Sum
from django.utils import timezone
from rest_framework.authentication import BaseAuthentication
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.attendance.models import Attendance
from apps.children.models import Child
from apps.core.models import KindergartenSettings, ScheduleItem
from apps.core.utils import month_end, parse_month

MAX_AGE = 24 * 3600  # initData 1 kundan eski bo'lsa qabul qilinmaydi


def verify_init_data(init_data, token=None, now=None):
    """Telegram WebApp initData'ni tekshiradi. To'g'ri bo'lsa foydalanuvchi (dict), aks holda None."""
    token = token or settings.TELEGRAM_BOT_TOKEN
    if not init_data or not token:
        return None
    data = dict(parse_qsl(init_data, keep_blank_values=True))
    received = data.pop("hash", "")
    check = "\n".join(f"{k}={v}" for k, v in sorted(data.items()))
    secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    expected = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, received):
        return None
    try:
        if (now or time.time()) - int(data.get("auth_date", 0)) > MAX_AGE:
            return None
        return json.loads(data.get("user", "{}")) or None
    except (ValueError, TypeError):
        return None


class TelegramUser:
    is_authenticated = True

    def __init__(self, info):
        self.id = int(info["id"])
        self.info = info


class TelegramWebAppAuth(BaseAuthentication):
    def authenticate(self, request):
        user = verify_init_data(request.headers.get("X-Telegram-Init-Data", ""))
        if not user or "id" not in user:
            raise AuthenticationFailed("Telegram orqali oching.")
        return TelegramUser(user), None


def parent_api(fn=None, methods=("GET",)):
    def wrap(f):
        f = permission_classes([AllowAny])(f)
        f = authentication_classes([TelegramWebAppAuth])(f)
        return api_view(list(methods))(f)
    return wrap(fn) if fn else wrap


def my_children(tg_user):
    # Shaxsiy chatda chat_id == foydalanuvchi ID
    return Child.objects.active().filter(parent_links__chat_id=tg_user.id).distinct()


MEAL_TIMES = ["breakfast", "lunch", "snack"]


@parent_api
def parent_home(request):
    from apps.kitchen.models import MenuItem

    s = KindergartenSettings.load()
    today = timezone.localdate()
    menu = {}
    for m in MenuItem.objects.filter(date=today).select_related("dish"):
        menu.setdefault(m.meal_time, []).append(m.dish.name)
    return Response({
        "children": [{"id": c.id, "full_name": c.full_name, "first_name": c.first_name} for c in my_children(request.user)],
        "kindergarten": {"name": s.name, "phone": s.phone, "address": s.address},
        "menu": [{"meal_time": t, "dishes": menu[t]} for t in MEAL_TIMES if t in menu],
        "schedule": [{"start": i.start.strftime("%H:%M"), "end": i.end.strftime("%H:%M") if i.end else None, "title": i.title}
                     for i in ScheduleItem.objects.all()],
        "date": today,
    })


@parent_api
def parent_child(request, child_id):
    from apps.finance.models import FeeInvoice, FeePayment
    from apps.finance.services import ensure_invoices

    child = my_children(request.user).filter(pk=child_id).first()
    if not child:
        return Response({"detail": "Topilmadi."}, status=404)
    today = timezone.localdate()
    month = parse_month(request.query_params.get("month")) or date(today.year, today.month, 1)
    end = month_end(month)

    a = Attendance.objects.filter(child=child, date=today).first()
    today_data = None
    if a:
        # Ichki izoh (note) ota-onaga berilmaydi (TZ 3.3)
        today_data = {
            "status": a.status,
            "arrived_at": a.arrived_at.strftime("%H:%M") if a.arrived_at else None,
            "left_at": a.left_at.strftime("%H:%M") if a.left_at else None,
            "meals": {t: getattr(a, t) for t in MEAL_TIMES},
            "behavior": a.behavior, "activities": a.activities, "summary": a.summary,
            "absence_reason": a.get_absence_reason_display() if a.absence_reason else "",
        }

    days = {d.day: s for d, s in Attendance.objects.filter(child=child, date__range=(month, end)).values_list("date", "status")}

    ensure_invoices(date(today.year, today.month, 1))
    inv = FeeInvoice.objects.filter(child=child).aggregate(s=Sum("amount"))["s"] or 0
    paid = FeePayment.objects.filter(child=child).aggregate(s=Sum("amount"))["s"] or 0
    paid_by_month = dict(FeePayment.objects.filter(child=child).values("month").annotate(s=Sum("amount")).values_list("month", "s"))
    invoices = [{"month": i.month, "amount": i.amount, "paid": paid_by_month.get(i.month, 0)}
                for i in FeeInvoice.objects.filter(child=child).order_by("-month")[:6]]
    s = KindergartenSettings.load()

    from apps.album.models import Photo

    photos = Photo.objects.all()[:30]

    return Response({
        "photos": [{"id": p.id, "url": p.image.url, "caption": p.caption, "created_at": p.created_at} for p in photos],
        "child": {"id": child.id, "full_name": child.full_name, "birth_date": child.birth_date, "monthly_fee": child.monthly_fee},
        "today": today_data,
        "month": {"month": month.strftime("%Y-%m"), "days_in_month": end.day, "first_weekday": month.weekday(),
                  "days": {str(k): v for k, v in days.items()},
                  "present": sum(1 for v in days.values() if v == "present"),
                  "absent": sum(1 for v in days.values() if v == "absent")},
        "payments": {"debt": max(inv - paid, 0), "fee_due_day": s.fee_due_day, "invoices": invoices,
                     "recent": [{"date": p.date, "amount": p.amount} for p in FeePayment.objects.filter(child=child).order_by("-date", "-id")[:5]]},
    })


@parent_api(methods=("GET", "POST"))
def parent_requests(request):
    """Ota-ona arizalari: ro'yxat va yangi ariza."""
    from apps.arizalar.models import ParentRequest
    from apps.arizalar.views import ParentRequestCreateSerializer, RequestSerializer

    kids = my_children(request.user)
    if request.method == "POST":
        s = ParentRequestCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        if not kids.filter(pk=s.validated_data["child"].pk).exists():
            return Response({"detail": "Topilmadi."}, status=404)
        info = request.user.info
        name = " ".join(x for x in (info.get("first_name"), info.get("last_name")) if x)
        r = s.save(chat_id=request.user.id, parent_name=name)
        return Response(RequestSerializer(r).data, status=201)
    qs = ParentRequest.objects.filter(child__in=kids).select_related("child")[:20]
    return Response(RequestSerializer(qs, many=True).data)
