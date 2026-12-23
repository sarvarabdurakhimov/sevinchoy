"""Payme (Merchant API, JSON-RPC) va Click (Prepare/Complete) qabul qiluvchi endpointlar."""

import base64
import hashlib
import hmac
import json
import time

from django.conf import settings
from django.db import transaction
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST
from rest_framework.response import Response

from apps.finance.services import debts
from apps.telegram_bot.webapp import my_children, parent_api

from .models import OnlinePayment
from .services import allocate, click_enabled, click_link, find_child, payme_enabled, payme_link

MIN_AMOUNT = 1000  # so'm
PAYME_TIMEOUT_MS = 12 * 3600 * 1000


def now_ms():
    return int(time.time() * 1000)


# ---------------- Payme ----------------

class PaymeError(Exception):
    def __init__(self, code, uz, data=None):
        self.code, self.uz, self.data = code, uz, data


def payme_auth_ok(request):
    header = request.headers.get("Authorization", "")
    if not header.startswith("Basic ") or not settings.PAYME_KEY:
        return False
    try:
        login, _, key = base64.b64decode(header[6:]).decode().partition(":")
    except Exception:
        return False
    return login == "Paycom" and hmac.compare_digest(key, settings.PAYME_KEY)


def _payme_child_amount(params):
    child = find_child((params.get("account") or {}).get("child_id"))
    if not child:
        raise PaymeError(-31050, "Bola topilmadi", "child_id")
    try:
        tiyin = int(params.get("amount"))
    except (TypeError, ValueError):
        raise PaymeError(-31001, "Summa noto'g'ri")
    if tiyin % 100 or tiyin < MIN_AMOUNT * 100:
        raise PaymeError(-31001, "Summa noto'g'ri")
    return child, tiyin // 100


def _tx_result(t):
    return {"create_time": t.create_time, "perform_time": t.perform_time, "cancel_time": t.cancel_time,
            "transaction": str(t.id), "state": t.state, "reason": t.reason}


def _get_tx(params):
    t = OnlinePayment.objects.select_for_update().filter(provider=OnlinePayment.PAYME, ext_id=str(params.get("id"))).first()
    if not t:
        raise PaymeError(-31003, "Tranzaksiya topilmadi")
    return t


def payme_method(method, params):
    if method == "CheckPerformTransaction":
        _payme_child_amount(params)
        return {"allow": True}

    if method == "CreateTransaction":
        t = OnlinePayment.objects.select_for_update().filter(provider=OnlinePayment.PAYME, ext_id=str(params.get("id"))).first()
        if t:
            if t.state != OnlinePayment.CREATED:
                raise PaymeError(-31008, "Tranzaksiya bajarib bo'lmaydi")
            if now_ms() - t.create_time > PAYME_TIMEOUT_MS:
                t.state, t.reason, t.cancel_time = OnlinePayment.CANCELLED, 4, now_ms()
                t.save()
                raise PaymeError(-31008, "Tranzaksiya muddati o'tgan")
            return {"create_time": t.create_time, "transaction": str(t.id), "state": t.state}
        child, amount = _payme_child_amount(params)
        t = OnlinePayment.objects.create(provider=OnlinePayment.PAYME, ext_id=str(params.get("id")), child=child, amount=amount,
                                         create_time=int(params.get("time") or now_ms()))
        return {"create_time": t.create_time, "transaction": str(t.id), "state": t.state}

    if method == "PerformTransaction":
        t = _get_tx(params)
        if t.state == OnlinePayment.PERFORMED:
            return {"transaction": str(t.id), "perform_time": t.perform_time, "state": t.state}
        if t.state != OnlinePayment.CREATED:
            raise PaymeError(-31008, "Tranzaksiya bekor qilingan")
        if now_ms() - t.create_time > PAYME_TIMEOUT_MS:
            t.state, t.reason, t.cancel_time = OnlinePayment.CANCELLED, 4, now_ms()
            t.save()
            raise PaymeError(-31008, "Tranzaksiya muddati o'tgan")
        t.fee_payments.set(allocate(t.child, t.amount, "payme", f"Payme #{t.ext_id[-8:]}"))
        t.state, t.perform_time = OnlinePayment.PERFORMED, now_ms()
        t.save()
        notify_paid(t)
        return {"transaction": str(t.id), "perform_time": t.perform_time, "state": t.state}

    if method == "CancelTransaction":
        t = _get_tx(params)
        if t.state in (OnlinePayment.CREATED, OnlinePayment.PERFORMED):
            if t.state == OnlinePayment.PERFORMED:
                for p in t.fee_payments.all():
                    p.delete()
                t.state = OnlinePayment.CANCELLED_AFTER
            else:
                t.state = OnlinePayment.CANCELLED
            t.reason, t.cancel_time = params.get("reason"), now_ms()
            t.save()
        return {"transaction": str(t.id), "cancel_time": t.cancel_time, "state": t.state}

    if method == "CheckTransaction":
        return _tx_result(_get_tx(params))

    if method == "GetStatement":
        qs = OnlinePayment.objects.filter(provider=OnlinePayment.PAYME, create_time__gte=params.get("from", 0),
                                          create_time__lte=params.get("to", 0)).order_by("create_time")
        return {"transactions": [{"id": t.ext_id, "time": t.create_time, "amount": t.amount * 100,
                                  "account": {"child_id": str(t.child_id)}, **_tx_result(t)} for t in qs]}

    raise PaymeError(-32601, "Metod topilmadi")


@csrf_exempt
@require_POST
def payme(request):
    try:
        body = json.loads(request.body or b"{}")
    except ValueError:
        return JsonResponse({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}})
    rid = body.get("id")
    if not payme_auth_ok(request):
        return JsonResponse({"jsonrpc": "2.0", "id": rid, "error": {"code": -32504, "message": {"uz": "Ruxsat yo'q", "ru": "Нет доступа", "en": "Unauthorized"}}})
    try:
        with transaction.atomic():
            result = payme_method(body.get("method"), body.get("params") or {})
        return JsonResponse({"jsonrpc": "2.0", "id": rid, "result": result})
    except PaymeError as e:
        err = {"code": e.code, "message": {"uz": e.uz, "ru": e.uz, "en": e.uz}}
        if e.data:
            err["data"] = e.data
        return JsonResponse({"jsonrpc": "2.0", "id": rid, "error": err})


# ---------------- Click ----------------

def click_sign_ok(p, with_prepare):
    parts = [p.get("click_trans_id", ""), p.get("service_id", ""), settings.CLICK_SECRET_KEY, p.get("merchant_trans_id", "")]
    if with_prepare:
        parts.append(p.get("merchant_prepare_id", ""))
    parts += [p.get("amount", ""), p.get("action", ""), p.get("sign_time", "")]
    expected = hashlib.md5("".join(parts).encode()).hexdigest()
    return bool(settings.CLICK_SECRET_KEY) and hmac.compare_digest(expected, p.get("sign_string", ""))


def click_reply(p, error, note, **extra):
    return JsonResponse({"click_trans_id": p.get("click_trans_id"), "merchant_trans_id": p.get("merchant_trans_id"),
                         "error": error, "error_note": note, **extra})


def click_amount(p):
    try:
        a = float(p.get("amount", ""))
    except ValueError:
        return None
    return int(a) if a == int(a) and a >= MIN_AMOUNT else None


@csrf_exempt
@require_POST
def click_prepare(request):
    p = request.POST
    if not click_sign_ok(p, False):
        return click_reply(p, -1, "SIGN CHECK FAILED")
    if p.get("action") != "0":
        return click_reply(p, -3, "Action not found")
    child = find_child(p.get("merchant_trans_id"))
    if not child:
        return click_reply(p, -5, "User does not exist")
    amount = click_amount(p)
    if amount is None:
        return click_reply(p, -2, "Incorrect parameter amount")
    t, _ = OnlinePayment.objects.get_or_create(provider=OnlinePayment.CLICK, ext_id=p.get("click_trans_id"),
                                               defaults={"child": child, "amount": amount, "create_time": now_ms()})
    if t.state == OnlinePayment.PERFORMED:
        return click_reply(p, -4, "Already paid")
    if t.state < 0:
        return click_reply(p, -9, "Transaction cancelled")
    return click_reply(p, 0, "Success", merchant_prepare_id=t.id)


@csrf_exempt
@require_POST
def click_complete(request):
    p = request.POST
    if not click_sign_ok(p, True):
        return click_reply(p, -1, "SIGN CHECK FAILED")
    if p.get("action") != "1":
        return click_reply(p, -3, "Action not found")
    with transaction.atomic():
        t = OnlinePayment.objects.select_for_update().filter(provider=OnlinePayment.CLICK, pk=p.get("merchant_prepare_id") or 0,
                                                              ext_id=p.get("click_trans_id")).first()
        if not t:
            return click_reply(p, -6, "Transaction does not exist")
        if click_amount(p) != t.amount:
            return click_reply(p, -2, "Incorrect parameter amount")
        if t.state == OnlinePayment.PERFORMED:
            return click_reply(p, -4, "Already paid", merchant_confirm_id=t.id)
        if t.state < 0:
            return click_reply(p, -9, "Transaction cancelled")
        if str(p.get("error", "0")) not in ("0", ""):  # Click tomonda xato — bekor
            t.state, t.cancel_time = OnlinePayment.CANCELLED, now_ms()
            t.save()
            return click_reply(p, -9, "Transaction cancelled")
        t.fee_payments.set(allocate(t.child, t.amount, "click", f"Click #{t.ext_id}"))
        t.state, t.perform_time = OnlinePayment.PERFORMED, now_ms()
        t.save()
    notify_paid(t)
    return click_reply(p, 0, "Success", merchant_confirm_id=t.id)


def notify_paid(t):
    from apps.telegram_bot.services import enqueue_for_child

    enqueue_for_child(t.child, f"💰 {t.child.full_name}: {t.amount:,} so'm to'lov qabul qilindi ({t.get_provider_display()}).".replace(",", " "), "paid")


# ---------------- Mini App ----------------

@parent_api
def parent_pay_links(request, child_id):
    """Mini App: to'lov havolalari (qarz summasi yoki ?amount=)."""
    child = my_children(request.user).filter(pk=child_id).first()
    if not child:
        return Response({"detail": "Topilmadi."}, status=404)
    if not (payme_enabled() or click_enabled()):
        return Response({"enabled": False})
    try:
        amount = int(request.query_params.get("amount") or 0)
    except ValueError:
        amount = 0
    if amount < MIN_AMOUNT:
        from django.utils import timezone
        from datetime import date

        t = timezone.localdate()
        d = next((x["debt"] for x in debts(date(t.year, t.month, 1)) if x["child"]["id"] == child.id), 0)
        amount = d or child.monthly_fee
    back = settings.TELEGRAM_BOT_USERNAME and f"https://t.me/{settings.TELEGRAM_BOT_USERNAME}"
    return Response({"enabled": True, "amount": amount,
                     "payme": payme_link(child, amount, back) if payme_enabled() else None,
                     "click": click_link(child, amount, back) if click_enabled() else None})
