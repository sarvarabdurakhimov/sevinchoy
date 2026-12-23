from django.conf import settings
from django.db import models
from django.db.models import Sum

from apps.core.utils import PaymentMethod


class Staff(models.Model):
    """TZ 3.4: F.I.Sh., lavozim, telefon, user (ixtiyoriy), oylik, oylik kuni, kunlik soat."""

    full_name = models.CharField("F.I.Sh.", max_length=200)
    position = models.CharField("lavozim", max_length=100)
    phone = models.CharField("telefon", max_length=20, blank=True)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                related_name="staff", verbose_name="login")
    salary = models.PositiveIntegerField("oylik")
    salary_day = models.PositiveSmallIntegerField("oylik kuni", default=5)
    daily_hours = models.DecimalField("kunlik soat", max_digits=4, decimal_places=1, default=8)
    eats_at_kindergarten = models.BooleanField("bog'chada ovqatlanadi", default=False)
    hired_date = models.DateField("ishga kirgan sana")
    left_date = models.DateField("ishdan ketgan sana", null=True, blank=True)

    class Meta:
        ordering = ["full_name"]

    def __str__(self):
        return self.full_name

    @property
    def is_active(self):
        return self.left_date is None


class WorkStatus(models.TextChoices):
    PRESENT = "present", "Keldi"
    ABSENT = "absent", "Kelmadi"
    SICK = "sick", "Kasal"
    LEAVE = "leave", "Ta'til"


class WorkLog(models.Model):
    staff = models.ForeignKey(Staff, on_delete=models.CASCADE, related_name="worklogs")
    date = models.DateField("sana")
    status = models.CharField("holat", max_length=10, choices=WorkStatus.choices)
    arrived_at = models.TimeField(null=True, blank=True)
    left_at = models.TimeField(null=True, blank=True)
    hours = models.DecimalField("soatlar", max_digits=4, decimal_places=1, default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["staff", "date"], name="unique_worklog_per_day")]

    def compute_hours(self):
        if self.status == WorkStatus.PRESENT and self.arrived_at and self.left_at:
            a = self.arrived_at.hour * 60 + self.arrived_at.minute
            b = self.left_at.hour * 60 + self.left_at.minute
            self.hours = round(max(b - a, 0) / 60, 1)
        else:
            self.hours = 0
            if self.status != WorkStatus.PRESENT:
                self.arrived_at = self.left_at = None


class Payroll(models.Model):
    """Bitta xodim — bir oyda bitta oylik hisobi."""

    staff = models.ForeignKey(Staff, on_delete=models.PROTECT, related_name="payrolls")
    month = models.DateField("oy")
    base_salary = models.PositiveIntegerField("asosiy oylik")
    bonus = models.PositiveIntegerField("bonus", default=0)
    penalty = models.PositiveIntegerField("jarima", default=0)
    note = models.CharField("izoh", max_length=300, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["staff", "month"], name="unique_payroll_per_month")]
        ordering = ["-month", "staff__full_name"]

    @property
    def total(self):
        return self.base_salary + self.bonus - self.penalty

    def paid_by_type(self):
        rows = dict(self.payments.values("kind").annotate(s=Sum("amount")).values_list("kind", "s"))
        return rows.get("advance") or 0, rows.get("salary") or 0

    @property
    def status(self):
        adv, sal = self.paid_by_type()
        paid = adv + sal
        if paid == 0:
            return "unpaid"
        return "paid" if paid >= self.total else "partial"


class PayrollPayment(models.Model):
    KIND = [("advance", "Avans"), ("salary", "Oylik")]

    payroll = models.ForeignKey(Payroll, on_delete=models.CASCADE, related_name="payments")
    kind = models.CharField("turi", max_length=10, choices=KIND)
    date = models.DateField("sana")
    amount = models.PositiveIntegerField("summa")
    method = models.CharField("usul", max_length=10, choices=PaymentMethod.CHOICES, default="cash")
    expense = models.OneToOneField("finance.Expense", null=True, on_delete=models.SET_NULL, related_name="payroll_payment")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["date", "id"]
