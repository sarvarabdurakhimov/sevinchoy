from django.db import models


class BotMessage(models.Model):
    """Xabarlar navbati (TZ 7): Telegram ishlamasa navbatda qoladi va qayta yuboriladi."""

    PENDING, SENT, FAILED = "pending", "sent", "failed"
    STATUS = [(PENDING, "Navbatda"), (SENT, "Yuborildi"), (FAILED, "Xato")]

    chat_id = models.BigIntegerField()
    text = models.TextField()
    photo = models.CharField(max_length=300, blank=True)  # MEDIA_ROOT ichidagi fayl
    kind = models.CharField(max_length=20, blank=True)
    status = models.CharField(max_length=10, choices=STATUS, default=PENDING)
    attempts = models.PositiveSmallIntegerField(default=0)
    next_try_at = models.DateTimeField(auto_now_add=True)
    error = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["id"]
        indexes = [models.Index(fields=["status", "next_try_at"])]


class JobRun(models.Model):
    """Kunlik ish bir kunda bir marta bajarilishi uchun."""

    job = models.CharField(max_length=30)
    date = models.DateField()
    sent = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["job", "date"], name="unique_job_per_day")]
