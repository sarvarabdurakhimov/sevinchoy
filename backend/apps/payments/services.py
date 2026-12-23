import base64
from datetime import date

from django.conf import settings
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.children.models import Child
from apps.finance.models import FeeInvoice, FeePayment
from apps.finance.services import ensure_invoices


def find_child(value):
    try:
        return Child.objects.active().filter(pk=int(str(value).strip())).first()
    except (TypeError, ValueError):
        return None


def allocate(child, amount, method, note):
    """To'lovni eng eski to'lanmagan oydan boshlab taqsimlaydi; ortig'i joriy oyga (oldindan to'lov)."""
    today = timezone.localdate()
    current = date(today.year, today.month, 1)
    ensure_invoices(current)
    paid = dict(FeePayment.objects.filter(child=child).values("month").annotate(s=Sum("amount")).values_list("month", "s"))
    created, rest = [], amount
    with transaction.atomic():
        for inv in FeeInvoice.objects.filter(child=child, month__lte=current).order_by("month"):
            due = inv.amount - (paid.get(inv.month) or 0)
            if due <= 0 or rest <= 0:
                continue
            part = min(due, rest)
            created.append(FeePayment.objects.create(child=child, month=inv.month, amount=part, date=today, method=method, note=note))
            rest -= part
        if rest > 0:
            created.append(FeePayment.objects.create(child=child, month=current, amount=rest, date=today, method=method, note=note))
    return created


def payme_enabled():
    return bool(settings.PAYME_MERCHANT_ID and settings.PAYME_KEY)


def click_enabled():
    return bool(settings.CLICK_SERVICE_ID and settings.CLICK_MERCHANT_ID and settings.CLICK_SECRET_KEY)


def payme_link(child, amount, return_url=""):
    params = f"m={settings.PAYME_MERCHANT_ID};ac.child_id={child.id};a={amount * 100}"
    if return_url:
        params += f";c={return_url}"
    host = "https://test.paycom.uz" if settings.PAYME_TEST else "https://checkout.paycom.uz"
    return f"{host}/{base64.b64encode(params.encode()).decode()}"


def click_link(child, amount, return_url=""):
    url = (f"https://my.click.uz/services/pay?service_id={settings.CLICK_SERVICE_ID}&merchant_id={settings.CLICK_MERCHANT_ID}"
           f"&amount={amount}&transaction_param={child.id}")
    return url + (f"&return_url={return_url}" if return_url else "")
