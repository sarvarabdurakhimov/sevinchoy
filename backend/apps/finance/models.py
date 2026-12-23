from django.conf import settings
from django.db import models

from apps.children.models import Child
from apps.core.utils import PaymentMethod

METHODS = PaymentMethod.CHOICES
FEE_METHODS = METHODS + [("payme", "Payme"), ("click", "Click")]


class FeeInvoice(models.Model):
    """Bola uchun oylik to'lov hisobi. Bitta bola — bir oyda bitta (TZ 3.5)."""

    child = models.ForeignKey(Child, on_delete=models.PROTECT, related_name="invoices", verbose_name="bola")
    month = models.DateField("oy")  # oyning 1-kuni
    amount = models.PositiveIntegerField("summa")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["child", "month"], name="unique_invoice_per_month")]
        ordering = ["-month", "child__last_name"]


class FeePayment(models.Model):
    child = models.ForeignKey(Child, on_delete=models.PROTECT, related_name="payments", verbose_name="bola")
    month = models.DateField("qaysi oy uchun")
    amount = models.PositiveIntegerField("summa")
    date = models.DateField("sana")
    method = models.CharField("usul", max_length=10, choices=FEE_METHODS, default="cash")
    note = models.CharField("izoh", max_length=300, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]


class Income(models.Model):
    """Boshqa kirim (bolalar to'lovidan tashqari)."""

    date = models.DateField("sana")
    category = models.CharField("toifa", max_length=100)
    amount = models.PositiveIntegerField("summa")
    note = models.CharField("izoh", max_length=300, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-date", "-id"]


class ExpenseCategory(models.Model):
    SALARY = "Maosh"
    FOOD = "Oziq-ovqat"

    name = models.CharField("nomi", max_length=100, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    @classmethod
    def get(cls, name):
        return cls.objects.get_or_create(name=name)[0]


class ExpenseSource(models.TextChoices):
    MANUAL = "manual", "Qo'lda"
    PAYROLL = "payroll", "Oylik"
    STOCK = "stock", "Masalliq"


class Expense(models.Model):
    date = models.DateField("sana")
    category = models.ForeignKey(ExpenseCategory, on_delete=models.PROTECT, verbose_name="toifa")
    amount = models.PositiveIntegerField("summa")
    method = models.CharField("usul", max_length=10, choices=METHODS, default="cash")
    note = models.CharField("izoh", max_length=300, blank=True)
    source = models.CharField("manba", max_length=10, choices=ExpenseSource.choices, default=ExpenseSource.MANUAL)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]
