from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import Sum


class MealTime(models.TextChoices):
    BREAKFAST = "breakfast", "Nonushta"
    LUNCH = "lunch", "Tushlik"
    SNACK = "snack", "Poldnik"


class Ingredient(models.Model):
    UNITS = [("kg", "kg"), ("l", "litr"), ("pcs", "dona")]

    name = models.CharField("nomi", max_length=100, unique=True)
    unit = models.CharField("birlik", max_length=5, choices=UNITS, default="kg")
    min_stock = models.DecimalField("minimal qoldiq", max_digits=12, decimal_places=3, default=0)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    @property
    def stock(self):
        """Qoldiq saqlanmaydi: kirim − chiqim (TZ 4)."""
        i = self.stock_in.aggregate(s=Sum("quantity"))["s"] or Decimal(0)
        o = self.stock_out.aggregate(s=Sum("quantity"))["s"] or Decimal(0)
        return i - o

    @property
    def last_price(self):
        last = self.stock_in.order_by("-date", "-id").first()
        return last.price if last else 0


class StockIn(models.Model):
    ingredient = models.ForeignKey(Ingredient, on_delete=models.PROTECT, related_name="stock_in")
    date = models.DateField("sana")
    quantity = models.DecimalField("miqdor", max_digits=12, decimal_places=3)
    price = models.PositiveIntegerField("1 birlik narxi")
    supplier = models.CharField("yetkazib beruvchi", max_length=200, blank=True)
    expense = models.OneToOneField("finance.Expense", null=True, on_delete=models.SET_NULL, related_name="stock_in")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-date", "-id"]

    @property
    def total(self):
        return int(round(self.quantity * self.price))


class Dish(models.Model):
    name = models.CharField("taom nomi", max_length=100, unique=True)
    meal_time = models.CharField("turi", max_length=10, choices=MealTime.choices)

    class Meta:
        ordering = ["meal_time", "name"]

    def __str__(self):
        return self.name


class DishIngredient(models.Model):
    dish = models.ForeignKey(Dish, on_delete=models.CASCADE, related_name="ingredients")
    ingredient = models.ForeignKey(Ingredient, on_delete=models.PROTECT, related_name="+")
    quantity = models.DecimalField("1 porsiya miqdori", max_digits=10, decimal_places=3)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["dish", "ingredient"], name="unique_dish_ingredient")]


class MenuItem(models.Model):
    date = models.DateField("sana")
    meal_time = models.CharField("ovqat vaqti", max_length=10, choices=MealTime.choices)
    dish = models.ForeignKey(Dish, on_delete=models.PROTECT, related_name="+")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["date", "meal_time", "dish"], name="unique_menu_item")]
        ordering = ["date", "meal_time"]


class MealCooked(models.Model):
    date = models.DateField("sana")
    dish = models.ForeignKey(Dish, on_delete=models.PROTECT, related_name="+")
    portions = models.PositiveIntegerField("porsiya soni")
    cooked_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]


class StockOut(models.Model):
    REASONS = [("meal", "Ovqat"), ("spoiled", "Buzilgan"), ("other", "Boshqa")]

    ingredient = models.ForeignKey(Ingredient, on_delete=models.PROTECT, related_name="stock_out")
    date = models.DateField("sana")
    quantity = models.DecimalField("miqdor", max_digits=12, decimal_places=3)
    reason = models.CharField("sabab", max_length=10, choices=REASONS)
    meal = models.ForeignKey(MealCooked, null=True, blank=True, on_delete=models.CASCADE, related_name="stock_out")
    note = models.CharField("izoh", max_length=300, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-date", "-id"]
