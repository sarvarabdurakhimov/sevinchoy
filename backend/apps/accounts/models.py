from django.contrib.auth.models import AbstractUser
from django.db import models


class Role(models.TextChoices):
    DIRECTOR = "director", "Direktor"
    ACCOUNTANT = "accountant", "Buxgalter"
    COOK = "cook", "Oshpaz"
    TEACHER = "teacher", "Tarbiyachi"


class User(AbstractUser):
    """TZ 4: login, parol, ism, familiya, telefon, rol, faol."""

    role = models.CharField("rol", max_length=20, choices=Role.choices, default=Role.TEACHER)
    phone = models.CharField("telefon", max_length=20, blank=True)
    failed_attempts = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "foydalanuvchi"
        verbose_name_plural = "foydalanuvchilar"

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip() or self.username
