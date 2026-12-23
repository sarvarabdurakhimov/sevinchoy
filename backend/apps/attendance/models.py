from django.conf import settings
from django.db import models

from apps.children.models import Child


class AttendanceStatus(models.TextChoices):
    PRESENT = "present", "Keldi"
    ABSENT = "absent", "Kelmadi"


class Source(models.TextChoices):
    MANUAL = "manual", "Qo'lda"
    CAMERA = "camera", "Kamera"


class Meal(models.TextChoices):
    FULL = "full", "To'liq yedi"
    PARTIAL = "partial", "Qisman yedi"
    NONE = "none", "Yemadi"


class Behavior(models.TextChoices):
    GOOD = "good", "Yaxshi"
    NORMAL = "normal", "O'rtacha"
    BAD = "bad", "Yomon"


class AbsenceReason(models.TextChoices):
    SICK = "sick", "Kasal"
    EXCUSED = "excused", "Sababli"
    UNEXCUSED = "unexcused", "Sababsiz"


class Attendance(models.Model):
    """TZ 3.2, 3.3, 4. Bitta bola uchun bir kunda bitta yozuv."""

    child = models.ForeignKey(Child, on_delete=models.PROTECT, related_name="attendance", verbose_name="bola")
    date = models.DateField("sana")
    status = models.CharField("holat", max_length=10, choices=AttendanceStatus.choices)
    source = models.CharField("manba", max_length=10, choices=Source.choices, default=Source.MANUAL)
    arrived_at = models.TimeField("kelgan vaqt", null=True, blank=True)
    left_at = models.TimeField("ketgan vaqt", null=True, blank=True)
    breakfast = models.CharField("nonushta", max_length=10, choices=Meal.choices, blank=True)
    lunch = models.CharField("tushlik", max_length=10, choices=Meal.choices, blank=True)
    snack = models.CharField("poldnik", max_length=10, choices=Meal.choices, blank=True)
    behavior = models.CharField("xulq", max_length=10, choices=Behavior.choices, blank=True)
    activities = models.TextField("mashg'ulotlar", blank=True)
    summary = models.TextField("xulosa", blank=True)
    # TZ 3.3: ichki izoh — ota-onaga ko'rsatilmaydi
    note = models.TextField("ichki izoh", blank=True)
    absence_reason = models.CharField("kelmaslik sababi", max_length=10, choices=AbsenceReason.choices, blank=True)
    marked_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL,
                                  related_name="+", verbose_name="kim belgiladi")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["child", "date"], name="unique_attendance_per_day")]
        ordering = ["date", "child__last_name", "child__first_name"]
        verbose_name = "davomat"
        verbose_name_plural = "davomat"

    PRESENT_ONLY_FIELDS = ["arrived_at", "left_at", "breakfast", "lunch", "snack", "behavior"]

    def clean_for_status(self):
        """"Keldi" bo'lmagan bolada vaqt, ovqat va xulq bo'lmaydi."""
        if self.status != AttendanceStatus.PRESENT:
            for f in self.PRESENT_ONLY_FIELDS:
                setattr(self, f, None if f in ("arrived_at", "left_at") else "")
        else:
            self.absence_reason = ""
