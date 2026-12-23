from django.conf import settings
from django.db import models


class ParentRequest(models.Model):
    """Ota-onadan ariza (Mini App orqali): kelmaslik yoki boshqa."""

    class Kind(models.TextChoices):
        ABSENCE = "absence", "Kelmaydi"
        PICKUP = "pickup", "Boshqa odam olib ketadi"
        OTHER = "other", "Boshqa"

    class Reason(models.TextChoices):
        SICK = "sick", "Kasal"
        EXCUSED = "excused", "Sababli"

    class Status(models.TextChoices):
        NEW = "new", "Yangi"
        ACCEPTED = "accepted", "Qabul qilindi"
        REJECTED = "rejected", "Rad etildi"

    child = models.ForeignKey("children.Child", on_delete=models.CASCADE, related_name="requests")
    chat_id = models.BigIntegerField()
    parent_name = models.CharField(max_length=200, blank=True)
    kind = models.CharField(max_length=10, choices=Kind.choices)
    date_from = models.DateField(null=True, blank=True)
    date_to = models.DateField(null=True, blank=True)
    reason = models.CharField(max_length=10, choices=Reason.choices, blank=True)
    text = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.NEW)
    answer = models.CharField(max_length=500, blank=True)
    answered_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    answered_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def covers(self, day):
        return self.kind == self.Kind.ABSENCE and self.date_from and self.date_from <= day <= (self.date_to or self.date_from)


def absence_requests_on(day):
    """Shu kunga kelmaslik arizalari (rad etilmaganlar): {child_id: ariza}."""
    qs = ParentRequest.objects.filter(kind=ParentRequest.Kind.ABSENCE, date_from__lte=day).exclude(status=ParentRequest.Status.REJECTED)
    out = {}
    for r in qs.order_by("created_at"):
        if r.covers(day):
            out[r.child_id] = r
    return out
