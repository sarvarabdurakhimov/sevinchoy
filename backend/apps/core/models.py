from datetime import time

from django.db import models


class KindergartenSettings(models.Model):
    """TZ 6 (12-sahifa): bog'cha nomi, manzil, telefon, bot xabar vaqtlari. Yagona yozuv."""

    name = models.CharField("bog'cha nomi", max_length=200, default="Bog'cha")
    address = models.CharField("manzil", max_length=300, blank=True)
    phone = models.CharField("telefon", max_length=50, blank=True)
    absent_notify_time = models.TimeField("kelmaganlar xabari vaqti", default=time(10, 0))
    daily_report_time = models.TimeField("kunlik hisobot vaqti", default=time(17, 30))
    fee_due_day = models.PositiveSmallIntegerField("to'lov muddati (oyning kuni)", default=10)
    fee_reminder_days = models.PositiveSmallIntegerField("necha kun oldin eslatish", default=3)

    class Meta:
        verbose_name = verbose_name_plural = "sozlamalar"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class ScheduleItem(models.Model):
    """Kun tartibi: 08:00–08:30 Nonushta va h.k."""

    start = models.TimeField("boshlanishi")
    end = models.TimeField("tugashi", null=True, blank=True)
    title = models.CharField("nomi", max_length=200)

    class Meta:
        ordering = ["start"]
        verbose_name = "kun tartibi"
        verbose_name_plural = "kun tartibi"
