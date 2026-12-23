from collections import defaultdict
from decimal import Decimal

from django.db import transaction
from django.db.models import Q
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response

from apps.accounts.permissions import ModulePermission, module_permission
from apps.attendance.models import Attendance, AttendanceStatus
from apps.audit.models import log
from apps.core.utils import month_end, parse_date, parse_month
from apps.finance.models import Expense, ExpenseCategory, ExpenseSource

from .models import Dish, Ingredient, MealCooked, MenuItem, StockIn, StockOut
from .serializers import (DishSerializer, IngredientSerializer, MealCookedSerializer, MealCreateSerializer,
                          MenuItemSerializer, StockInSerializer, StockOutSerializer)

KitchenPerm = module_permission("kitchen")
MenuPerm = module_permission("menu")


class IngredientViewSet(viewsets.ModelViewSet):
    module = "kitchen"
    permission_classes = [ModulePermission]
    serializer_class = IngredientSerializer
    queryset = Ingredient.objects.all()

    def get_permissions(self):
        # Taomlar (retsept) sahifasi uchun masalliqlar ro'yxatini o'qish dishes huquqi bilan ham mumkin
        if self.action == "list":
            return [module_permission("dishes")()]
        return super().get_permissions()

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        if obj.stock_in.exists() or obj.stock_out.exists():
            return Response({"detail": "Kirim yoki chiqimi bor masalliqni o'chirib bo'lmaydi."}, status=400)
        return super().destroy(request, *args, **kwargs)


def in_month(qs, request):
    m = parse_month(request.query_params.get("month"))
    return qs.filter(date__range=(m, month_end(m))) if m else qs.none()


class StockInViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    module = "kitchen"
    permission_classes = [ModulePermission]
    serializer_class = StockInSerializer

    def get_queryset(self):
        qs = StockIn.objects.select_related("ingredient")
        return in_month(qs, self.request) if self.action == "list" else qs

    @transaction.atomic
    def perform_create(self, serializer):
        """Kirim yoziladi, qoldiq oshadi, "Oziq-ovqat" xarajati yaratiladi (TZ 3.6)."""
        s = serializer.save(created_by=self.request.user)
        s.expense = Expense.objects.create(
            date=s.date, category=ExpenseCategory.get(ExpenseCategory.FOOD), amount=s.total,
            source=ExpenseSource.STOCK, created_by=self.request.user,
            note=f"{s.ingredient.name} {s.quantity.normalize()} {s.ingredient.unit}" + (f", {s.supplier}" if s.supplier else ""),
        )
        s.save(update_fields=["expense"])
        log(self.request.user, "stock_in", s, f"Masalliq kirimi: {s.ingredient.name} {s.quantity.normalize()}, {s.total} so'm")

    @transaction.atomic
    def perform_destroy(self, instance):
        if instance.ingredient.stock - instance.quantity < 0:
            from rest_framework.exceptions import ValidationError
            raise ValidationError({"detail": "Bu kirim allaqachon ishlatilgan, o'chirib bo'lmaydi."})
        log(self.request.user, "stock_in_delete", instance, f"Kirim o'chirildi: {instance.ingredient.name}, {instance.total} so'm")
        if instance.expense:
            instance.expense.delete()
        instance.delete()


class StockOutViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """Buzilgan yoki boshqa maqsadda ishlatilgan masalliq (TZ 3.6)."""

    module = "kitchen"
    permission_classes = [ModulePermission]
    serializer_class = StockOutSerializer

    def get_queryset(self):
        qs = StockOut.objects.select_related("ingredient")
        return in_month(qs, self.request) if self.action == "list" else qs

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    def destroy(self, request, *args, **kwargs):
        if self.get_object().meal_id:
            return Response({"detail": "Ovqat chiqimi \"Ovqat tayyorlash\" bo'limida o'zgartiriladi."}, status=400)
        return super().destroy(request, *args, **kwargs)


class DishViewSet(viewsets.ModelViewSet):
    module = "dishes"
    permission_classes = [ModulePermission]
    serializer_class = DishSerializer
    queryset = Dish.objects.prefetch_related("ingredients__ingredient")

    def destroy(self, request, *args, **kwargs):
        dish = self.get_object()
        if MenuItem.objects.filter(dish=dish).exists() or MealCooked.objects.filter(dish=dish).exists():
            return Response({"detail": "Menyuda yoki tayyorlangan ovqatlarda ishlatilgan taomni o'chirib bo'lmaydi."}, status=400)
        return super().destroy(request, *args, **kwargs)


class MenuItemViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    module = "menu"
    permission_classes = [ModulePermission]
    serializer_class = MenuItemSerializer

    def get_queryset(self):
        qs = MenuItem.objects.select_related("dish")
        if self.action == "list":
            p = self.request.query_params
            start, end = parse_date(p.get("from")), parse_date(p.get("to") or p.get("from"))
            qs = qs.filter(date__range=(start, end)) if start and end else qs.none()
        return qs


def present_count(d):
    return Attendance.objects.filter(date=d, status=AttendanceStatus.PRESENT).count()


def staff_eating_count(d):
    from apps.staff.models import Staff

    return Staff.objects.filter(eats_at_kindergarten=True, hired_date__lte=d).filter(
        Q(left_date__isnull=True) | Q(left_date__gte=d)).count()


@api_view(["GET"])
@permission_classes([KitchenPerm])
def meal_suggest(request):
    """Porsiya taklifi: bugun kelgan bolalar + ovqatlanadigan xodimlar (TZ 3.6)."""
    d = parse_date(request.query_params.get("date"))
    if not d:
        return Response({"detail": "Sana noto'g'ri."}, status=400)
    children, staff = present_count(d), staff_eating_count(d)
    portions = children + staff
    cooked = set(MealCooked.objects.filter(date=d).values_list("dish_id", flat=True))
    menu = []
    for m in MenuItem.objects.filter(date=d).select_related("dish"):
        need = []
        for di in m.dish.ingredients.select_related("ingredient"):
            q = di.quantity * portions
            need.append({"ingredient": di.ingredient_id, "name": di.ingredient.name, "unit": di.ingredient.unit,
                         "per_portion": str(di.quantity), "quantity": str(q.normalize()), "stock": str(di.ingredient.stock.normalize()),
                         "enough": di.ingredient.stock >= q})
        menu.append({"meal_time": m.meal_time, "dish": m.dish_id, "dish_name": m.dish.name, "cooked": m.dish_id in cooked, "ingredients": need})
    return Response({"date": d, "children": children, "staff": staff, "portions": portions, "menu": menu,
                     "allergies": allergies_on(d)})


def allergies_on(d):
    """Shu kuni kelgan, allergiyasi bor bolalar (oshpaz uchun ogohlantirish)."""
    from apps.attendance.models import Attendance

    rows = Attendance.objects.filter(date=d, status="present").exclude(child__allergies="").select_related("child")
    return [{"child": a.child.full_name, "allergies": a.child.allergies} for a in rows]


def write_meal_items(meal, items, user):
    for ingredient, qty in items:
        if qty > 0:
            StockOut.objects.create(ingredient=ingredient, date=meal.date, quantity=qty, reason="meal", meal=meal, created_by=user)


def check_stock(items, freed=None):
    """Omborda yetarli emasligini tekshiradi. freed — tuzatishda qaytariladigan miqdorlar."""
    freed = freed or {}
    errors = [f"{i.name}: kerak {q.normalize()}, omborda {(i.stock + freed.get(i.id, 0)).normalize()}"
              for i, q in items if q > i.stock + freed.get(i.id, 0)]
    return errors


class MealViewSet(mixins.ListModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    module = "kitchen"
    permission_classes = [ModulePermission]
    serializer_class = MealCookedSerializer

    def get_queryset(self):
        qs = MealCooked.objects.select_related("dish", "cooked_by")
        if self.action == "list":
            d = parse_date(self.request.query_params.get("date"))
            qs = qs.filter(date=d)
        return qs

    def create(self, request):
        """Tasdiqlanganda retsept × porsiya bo'yicha masalliqlar ombordan ayiriladi (TZ 3.6)."""
        s = MealCreateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        v = s.validated_data
        if "items" in v:
            items = [(i["ingredient"], i["quantity"]) for i in v["items"]]
        else:
            items = [(di.ingredient, di.quantity * v["portions"]) for di in v["dish"].ingredients.select_related("ingredient")]
        if errors := check_stock(items):
            return Response({"detail": "Omborda yetarli emas: " + "; ".join(errors)}, status=400)
        with transaction.atomic():
            meal = MealCooked.objects.create(date=v["date"], dish=v["dish"], portions=v["portions"], cooked_by=request.user)
            write_meal_items(meal, items, request.user)
        return Response(MealCookedSerializer(meal).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def adjust(self, request, pk=None):
        """Haqiqiy sarf boshqacha bo'lsa, oshpaz miqdorni tuzatadi."""
        meal = self.get_object()
        s = MealCreateSerializer(data={"date": meal.date, "dish": meal.dish_id, **request.data})
        s.is_valid(raise_exception=True)
        items = [(i["ingredient"], i["quantity"]) for i in s.validated_data.get("items", [])]
        freed = defaultdict(Decimal)
        for so in meal.stock_out.all():
            freed[so.ingredient_id] += so.quantity
        if errors := check_stock(items, freed):
            return Response({"detail": "Omborda yetarli emas: " + "; ".join(errors)}, status=400)
        with transaction.atomic():
            meal.portions = s.validated_data["portions"]
            meal.save(update_fields=["portions"])
            meal.stock_out.all().delete()
            write_meal_items(meal, items, request.user)
        return Response(MealCookedSerializer(meal).data)


def price_on(ingredient_id, d, cache):
    """Narx oxirgi kirimdan (TZ 5)."""
    key = (ingredient_id, d)
    if key not in cache:
        last = StockIn.objects.filter(ingredient_id=ingredient_id, date__lte=d).order_by("-date", "-id").first()
        cache[key] = last.price if last else 0
    return cache[key]


def day_cost(d, cache):
    rows = defaultdict(lambda: {"quantity": Decimal(0)})
    for so in StockOut.objects.filter(date=d, reason="meal").select_related("ingredient"):
        r = rows[so.ingredient_id]
        r.update(name=so.ingredient.name, unit=so.ingredient.unit)
        r["quantity"] += so.quantity
    items, total = [], 0
    for iid, r in rows.items():
        cost = int(round(r["quantity"] * price_on(iid, d, cache)))
        total += cost
        items.append({"name": r["name"], "unit": r["unit"], "quantity": str(r["quantity"].normalize()), "cost": cost})
    kids = present_count(d)
    return {"date": d, "items": sorted(items, key=lambda x: -x["cost"]), "total": total, "children": kids,
            "per_child": round(total / kids) if kids else 0}


@api_view(["GET"])
@permission_classes([KitchenPerm])
def kitchen_report(request):
    """Bir bolaga ovqat tannarxi (kun) = kunlik masalliq sarfi narxi ÷ kelgan bolalar (TZ 5)."""
    cache = {}
    if request.query_params.get("month"):
        m = parse_month(request.query_params["month"])
        if not m:
            return Response({"detail": "Oy noto'g'ri."}, status=400)
        days = sorted(set(StockOut.objects.filter(date__range=(m, month_end(m)), reason="meal").values_list("date", flat=True)))
        rows = [day_cost(d, cache) for d in days]
        for r in rows:
            r.pop("items")
        spoiled = StockOut.objects.filter(date__range=(m, month_end(m))).exclude(reason="meal").select_related("ingredient")
        return Response({"month": m, "days": rows, "total": sum(r["total"] for r in rows),
                         "spoiled": [{"date": s.date, "name": s.ingredient.name, "unit": s.ingredient.unit,
                                      "quantity": str(s.quantity.normalize()), "reason": s.get_reason_display(), "note": s.note} for s in spoiled]})
    d = parse_date(request.query_params.get("date"))
    if not d:
        return Response({"detail": "Sana noto'g'ri."}, status=400)
    return Response(day_cost(d, cache))
