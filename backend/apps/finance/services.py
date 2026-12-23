from django.db.models import Q, Sum

from apps.children.models import Child
from apps.core.utils import month_end

from .models import FeeInvoice, FeePayment


def ensure_invoices(month):
    """Oy uchun har bir faol bolaga hisob yaratadi (TZ 3.5). Bor bo'lsa tegmaydi."""
    end = month_end(month)
    kids = Child.objects.filter(joined_date__lte=end).filter(Q(left_date__isnull=True) | Q(left_date__gte=month))
    existing = set(FeeInvoice.objects.filter(month=month).values_list("child_id", flat=True))
    new = [FeeInvoice(child=c, month=month, amount=c.monthly_fee) for c in kids if c.id not in existing]
    FeeInvoice.objects.bulk_create(new, ignore_conflicts=True)
    return len(new)


def debts(until_month):
    """Bola qarzi = hisoblangan to'lovlar − to'langan summalar (TZ 5). Qarzi borlar ro'yxati."""
    inv = {r["child"]: r for r in FeeInvoice.objects.filter(month__lte=until_month).values("child").annotate(s=Sum("amount"))}
    paid = dict(FeePayment.objects.values("child").annotate(s=Sum("amount")).values_list("child", "s"))
    result = []
    children = Child.objects.in_bulk(list(inv.keys()))
    for cid, r in inv.items():
        debt = r["s"] - (paid.get(cid) or 0)
        if debt <= 0:
            continue
        # Necha oylik qarz: eng yangi hisoblardan boshlab qarzni yopguncha
        months, rest = [], debt
        for i in FeeInvoice.objects.filter(child_id=cid, month__lte=until_month).order_by("-month"):
            if rest <= 0:
                break
            months.append(i.month)
            rest -= i.amount
        c = children[cid]
        result.append({
            "child": {"id": c.id, "full_name": c.full_name, "phone": c.phone, "parent_name": c.parent_name, "is_active": c.is_active},
            "debt": debt,
            "months": len(months),
            "oldest_month": min(months) if months else None,
        })
    result.sort(key=lambda x: -x["debt"])
    return result
