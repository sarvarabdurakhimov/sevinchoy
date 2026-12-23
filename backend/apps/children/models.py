import secrets
import string

from django.db import models

CODE_ALPHABET = string.ascii_uppercase.replace("O", "").replace("I", "") + "23456789"


def generate_telegram_code():
    """TZ 3.8: 8 belgili kod."""
    while True:
        code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))
        if not Child.objects.filter(telegram_code=code).exists():
            return code


class ChildQuerySet(models.QuerySet):
    def active(self):
        return self.filter(left_date__isnull=True)

    def left(self):
        return self.filter(left_date__isnull=False)

class Gender(models.TextChoices):
    BOY = "m", "O'g'il"
    GIRL = "f", "Qiz"


class Child(models.Model):
    """TZ 3.1, 4. Bola o'chirilmaydi, faqat "ketgan" bo'ladi."""

    first_name = models.CharField("ism", max_length=100)
    last_name = models.CharField("familiya", max_length=100)
    birth_date = models.DateField("tug'ilgan sana")
    gender = models.CharField("jinsi", max_length=1, choices=Gender.choices)
    parent_name = models.CharField("ota-ona", max_length=200)
    phone = models.CharField("telefon", max_length=20)
    address = models.CharField("manzil", max_length=300, blank=True)
    monthly_fee = models.PositiveIntegerField("oylik to'lov (so'm)")
    joined_date = models.DateField("kelgan sana")
    left_date = models.DateField("ketgan sana", null=True, blank=True)
    left_reason = models.CharField("ketish sababi", max_length=300, blank=True)
    note = models.TextField("izoh", blank=True)
    telegram_code = models.CharField("telegram kodi", max_length=8, unique=True, blank=True)
    allergies = models.CharField("allergiya", max_length=300, blank=True)
    health_notes = models.TextField("sog'liq", blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = ChildQuerySet.as_manager()

    class Meta:
        ordering = ["last_name", "first_name"]
        verbose_name = "bola"
        verbose_name_plural = "bolalar"

    def __str__(self):
        return self.full_name

    @property
    def full_name(self):
        return f"{self.last_name} {self.first_name}"

    @property
    def is_active(self):
        return self.left_date is None

    def save(self, *args, **kwargs):
        if not self.telegram_code:
            self.telegram_code = generate_telegram_code()
        super().save(*args, **kwargs)


class ParentLink(models.Model):
    """TZ 3.8: bitta bolaga bir nechta ota-ona, bitta ota-onaga bir nechta bola."""

    child = models.ForeignKey(Child, on_delete=models.CASCADE, related_name="parent_links", verbose_name="bola")
    chat_id = models.BigIntegerField("telegram chat ID")
    name = models.CharField("ism", max_length=200, blank=True)
    phone = models.CharField("telefon", max_length=20, blank=True)
    linked_at = models.DateTimeField("ulangan sana", auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["child", "chat_id"], name="unique_parent_link")]
        verbose_name = "ota-ona ulanishi"
        verbose_name_plural = "ota-ona ulanishlari"
