import calendar
from datetime import date

from django.utils import timezone


class PaymentMethod:
    CHOICES = [("cash", "Naqd"), ("card", "Karta"), ("transfer", "O'tkazma")]


def parse_month(value):
    """'2026-12' -> date(2026, 12, 1). Bo'sh bo'lsa joriy oy. Noto'g'ri bo'lsa None."""
    if not value:
        t = timezone.localdate()
        return date(t.year, t.month, 1)
    try:
        y, m = (int(x) for x in value.split("-")[:2])
        return date(y, m, 1)
    except (ValueError, TypeError):
        return None


def month_end(first):
    return date(first.year, first.month, calendar.monthrange(first.year, first.month)[1])


def parse_date(value):
    if not value:
        return timezone.localdate()
    try:
        return date.fromisoformat(value)
    except ValueError:
        return None
