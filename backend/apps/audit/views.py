from django.db.models import Q
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from apps.accounts.permissions import module_permission
from apps.core.utils import parse_date

from .models import AuditLog

ACTIONS = {
    "fee_payment": "To'lov",
    "fee_payment_delete": "To'lov o'chirildi",
    "invoice_change": "Hisob o'zgardi",
    "expense": "Xarajat",
    "expense_delete": "Xarajat o'chirildi",
    "payroll_change": "Bonus/jarima",
    "payroll_payment": "Oylik to'lovi",
    "payroll_payment_delete": "Oylik bekor qilindi",
    "stock_in": "Masalliq kirimi",
    "stock_in_delete": "Kirim o'chirildi",
    "child_leave": "Bola chiqarildi",
    "telegram_code_reset": "Telegram kodi",
}


@api_view(["GET"])
@permission_classes([module_permission("audit")])
def audit_list(request):
    """TZ 2: o'zgarishlar tarixi — kim, qachon, nima."""
    p = request.query_params
    qs = AuditLog.objects.select_related("user")
    if p.get("action"):
        qs = qs.filter(action=p["action"])
    if p.get("user"):
        qs = qs.filter(user_id=p["user"])
    if p.get("from") and (d := parse_date(p["from"])):
        qs = qs.filter(created_at__date__gte=d)
    if p.get("to") and (d := parse_date(p["to"])):
        qs = qs.filter(created_at__date__lte=d)
    if p.get("q"):
        qs = qs.filter(Q(description__icontains=p["q"]))
    try:
        page = max(int(p.get("page", 1)), 1)
    except ValueError:
        page = 1
    size = 50
    total = qs.count()
    rows = [{
        "id": a.id,
        "created_at": a.created_at,
        "user": a.user.full_name if a.user else "—",
        "role": a.user.get_role_display() if a.user else "",
        "action": a.action,
        "action_display": ACTIONS.get(a.action, a.action),
        "description": a.description,
    } for a in qs[(page - 1) * size: page * size]]
    return Response({"rows": rows, "total": total, "page": page, "pages": (total + size - 1) // size or 1, "actions": ACTIONS})
