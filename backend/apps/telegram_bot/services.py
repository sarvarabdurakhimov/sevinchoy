"""Telegram bot mantig'i (TZ 3.8). Bot jarayoni faqat shu funksiyalarni chaqiradi."""

import re
from datetime import date, datetime, timedelta
from html import escape

from django.db import IntegrityError, transaction
from django.db.models import Q, Sum
from django.utils import timezone

from apps.attendance.models import Attendance, AttendanceStatus
from apps.children.models import Child, ParentLink
from apps.core.models import KindergartenSettings

from .models import BotMessage, JobRun

MEAL = {"full": "to'liq yedi", "partial": "qisman yedi", "none": "yemadi"}
BEHAVIOR = {"good": "yaxshi", "normal": "o'rtacha", "bad": "yomon"}
MEAL_TIMES = {"breakfast": "Nonushta", "lunch": "Tushlik", "snack": "Poldnik"}
MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"]


def money(n):
    return f"{n:,}".replace(",", " ") + " so'm"


def normalize_phone(phone):
    """Oxirgi 9 raqam: +998 90 123-45-67 -> 901234567"""
    digits = re.sub(r"\D", "", phone or "")
    return digits[-9:]


# ---------- Ulanish ----------

def find_child_by_code(code):
    code = (code or "").strip().upper()
    if not re.fullmatch(r"[A-Z0-9]{8}", code):
        return None
    return Child.objects.active().filter(telegram_code=code).first()


def link_parent(child_id, chat_id, phone, name=""):
    """Telefon kartochkadagi raqamga mos kelsa ulaydi. (ok, matn) qaytaradi."""
    child = Child.objects.active().filter(pk=child_id).first()
    if not child:
        return False, "Kod eskirgan. Bog'chadan yangi kod oling."
    if not normalize_phone(phone) or normalize_phone(phone) != normalize_phone(child.phone):
        return False, "Raqam mos kelmadi. Bog'chaga murojaat qiling."
    try:
        with transaction.atomic():
            ParentLink.objects.get_or_create(child=child, chat_id=chat_id, defaults={"name": name[:200], "phone": phone[:20]})
    except IntegrityError:
        pass
    return True, f"✅ <b>{escape(child.full_name)}</b> ulandi."


def children_for_chat(chat_id):
    return list(Child.objects.active().filter(parent_links__chat_id=chat_id).distinct())


# ---------- Ota-ona so'raydigan ma'lumotlar ----------

def text_today(child, d=None):
    d = d or timezone.localdate()
    a = Attendance.objects.filter(child=child, date=d).first()
    name = f"<b>{escape(child.full_name)}</b>"
    if not a:
        return f"{name}\nBugun hali belgilanmagan."
    if a.status == AttendanceStatus.ABSENT:
        return f"{name}\n❌ Bugun kelmadi."
    lines = [name, f"✅ Keldi{' ' + a.arrived_at.strftime('%H:%M') if a.arrived_at else ''}"
             + (f", ketdi {a.left_at.strftime('%H:%M')}" if a.left_at else "")]
    for f, label in MEAL_TIMES.items():
        v = getattr(a, f)
        if v:
            lines.append(f"{label}: {MEAL[v]}")
    if a.behavior:
        lines.append(f"Xulq: {BEHAVIOR[a.behavior]}")
    if a.activities:
        lines.append(f"Mashg'ulotlar: {escape(a.activities)}")
    if a.summary:
        lines.append(f"Xulosa: {escape(a.summary)}")
    # Ichki izoh (a.note) ota-onaga ko'rsatilmaydi (TZ 3.3)
    return "\n".join(lines)


def text_menu(d=None):
    from apps.kitchen.models import MenuItem

    d = d or timezone.localdate()
    items = MenuItem.objects.filter(date=d).select_related("dish")
    if not items:
        return "Bugun menyu kiritilmagan."
    by_time = {}
    for m in items:
        by_time.setdefault(m.meal_time, []).append(m.dish.name)
    lines = ["🍽 <b>Bugungi menyu</b>"]
    for t, label in MEAL_TIMES.items():
        if t in by_time:
            lines.append(f"{label}: {escape(', '.join(by_time[t]))}")
    return "\n".join(lines)


def text_month_attendance(child, d=None):
    d = d or timezone.localdate()
    qs = Attendance.objects.filter(child=child, date__year=d.year, date__month=d.month)
    present = qs.filter(status=AttendanceStatus.PRESENT).count()
    absent = qs.filter(status=AttendanceStatus.ABSENT).count()
    return f"<b>{escape(child.full_name)}</b> — {MONTHS[d.month - 1]}\n✅ Keldi: {present} kun\n❌ Kelmadi: {absent} kun"


def child_debt(child):
    from apps.finance.models import FeeInvoice, FeePayment

    inv = FeeInvoice.objects.filter(child=child).aggregate(s=Sum("amount"))["s"] or 0
    paid = FeePayment.objects.filter(child=child).aggregate(s=Sum("amount"))["s"] or 0
    return inv - paid


def text_payments(child):
    from apps.finance.models import FeePayment
    from apps.finance.services import ensure_invoices

    t = timezone.localdate()
    ensure_invoices(date(t.year, t.month, 1))
    debt = child_debt(child)
    lines = [f"<b>{escape(child.full_name)}</b>", f"Oylik to'lov: {money(child.monthly_fee)}"]
    lines.append(f"❗ Qarz: {money(debt)}" if debt > 0 else "✅ Qarz yo'q")
    last = FeePayment.objects.filter(child=child).order_by("-date", "-id")[:3]
    if last:
        lines.append("Oxirgi to'lovlar:")
        lines += [f"• {p.date:%d.%m.%Y} — {money(p.amount)}" for p in last]
    return "\n".join(lines)


def text_contact():
    s = KindergartenSettings.load()
    lines = [f"🏫 <b>{escape(s.name)}</b>"]
    if s.phone:
        lines.append(f"📞 {escape(s.phone)}")
    if s.address:
        lines.append(f"📍 {escape(s.address)}")
    return "\n".join(lines)


# ---------- Navbat ----------

def enqueue_for_child(child, text, kind=""):
    chats = set(ParentLink.objects.filter(child=child).values_list("chat_id", flat=True))
    BotMessage.objects.bulk_create([BotMessage(chat_id=c, text=text, kind=kind) for c in chats])
    return len(chats)


def notify_arrived(attendance):
    """Bola "keldi" deb belgilanganda ota-onaga xabar (TZ 3.8, 3.9)."""
    if attendance.date != timezone.localdate() or attendance.status != AttendanceStatus.PRESENT:
        return 0
    t = f" ({attendance.arrived_at.strftime('%H:%M')})" if attendance.arrived_at else ""
    return enqueue_for_child(attendance.child, f"✅ <b>{escape(attendance.child.full_name)}</b> bog'chaga yetib keldi{t}.", "arrived")


def due_messages(limit=25):
    now = timezone.now()
    return list(BotMessage.objects.filter(status=BotMessage.PENDING, next_try_at__lte=now)[:limit])


def mark_sent(msg_id):
    BotMessage.objects.filter(pk=msg_id).update(status=BotMessage.SENT, sent_at=timezone.now(), error="")


MAX_ATTEMPTS = 10


def mark_failed(msg_id, error, permanent=False, retry_after=None):
    """Qayta urinish: 1, 2, 4 ... 60 daqiqa. permanent — ota-ona botni bloklagan va h.k."""
    m = BotMessage.objects.get(pk=msg_id)
    m.attempts += 1
    m.error = str(error)[:300]
    if permanent or m.attempts >= MAX_ATTEMPTS:
        m.status = BotMessage.FAILED
    else:
        delay = retry_after or min(60, 2 ** (m.attempts - 1)) * 60
        m.next_try_at = timezone.now() + timedelta(seconds=delay)
    m.save()


# ---------- Jadval bo'yicha ishlar (TZ 7-bo'lim jadvali) ----------

def active_children_on(d):
    return Child.objects.filter(joined_date__lte=d).filter(Q(left_date__isnull=True) | Q(left_date__gte=d))


def job_absent(d):
    """10:00 — belgilanmagan yoki "kelmadi" bolalar ota-onasiga.
    Bugun hech kim belgilanmagan bo'lsa (dam olish kuni), hech narsa yuborilmaydi."""
    records = {a.child_id: a for a in Attendance.objects.filter(date=d)}
    if not records:
        return 0
    n = 0
    for c in active_children_on(d).filter(parent_links__isnull=False).distinct():
        a = records.get(c.id)
        if a and a.status == AttendanceStatus.PRESENT:
            continue
        name = f"<b>{escape(c.full_name)}</b>"
        text = f"❌ {name} bugun bog'chaga kelmadi." if a else f"⚠️ {name} bugun hali belgilanmagan."
        n += enqueue_for_child(c, text, "absent")
    return n


def job_daily_report(d):
    """Kun oxiri — kelgan bolalar ota-onasiga kunlik hisobot."""
    n = 0
    ids = Attendance.objects.filter(date=d, status=AttendanceStatus.PRESENT).values_list("child_id", flat=True)
    for c in Child.objects.filter(pk__in=ids, parent_links__isnull=False).distinct():
        n += enqueue_for_child(c, "📋 Kunlik hisobot\n" + text_today(c, d), "report")
    return n


def job_fee_reminder(d):
    """To'lov muddatidan N kun oldin va o'sha kuni — qarzi bor ota-onalarga."""
    s = KindergartenSettings.load()
    if d.day not in (s.fee_due_day - s.fee_reminder_days, s.fee_due_day):
        return 0
    from apps.finance.services import ensure_invoices

    ensure_invoices(date(d.year, d.month, 1))
    n = 0
    for c in Child.objects.active().filter(parent_links__isnull=False).distinct():
        debt = child_debt(c)
        if debt > 0:
            when = "bugun" if d.day == s.fee_due_day else f"{s.fee_due_day}-{MONTHS[d.month - 1]}gacha"
            n += enqueue_for_child(c, f"💰 <b>{escape(c.full_name)}</b>: {money(debt)} to'lov {when} to'lanishi kerak.", "fee")
    return n


WINDOW = timedelta(hours=2)  # kechikib ishga tushsa ham eski xabarlar yuborilmaydi


def run_due_jobs(now=None):
    """Vaqti kelgan ishlarni bir kunda bir marta bajaradi. {ish: yuborilgan} qaytaradi."""
    now = timezone.localtime(now)
    d = now.date()
    s = KindergartenSettings.load()
    from datetime import time

    jobs = [
        ("absent", s.absent_notify_time, job_absent),
        ("report", s.daily_report_time, job_daily_report),
        ("fee", time(9, 0), job_fee_reminder),
    ]
    done = {}
    for name, at, fn in jobs:
        start = timezone.make_aware(datetime.combine(d, at))
        if not (start <= now <= start + WINDOW):
            continue
        try:
            with transaction.atomic():
                run = JobRun.objects.create(job=name, date=d)
                run.sent = fn(d)
                run.save(update_fields=["sent"])
                done[name] = run.sent
        except IntegrityError:
            pass  # bugun allaqachon bajarilgan
    return done
