from django.conf import settings
from django.db import models


class AuditLog(models.Model):
    """TZ 2: kim, qachon, nima o'zgardi."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, verbose_name="kim")
    created_at = models.DateTimeField("qachon", auto_now_add=True)
    action = models.CharField("amal", max_length=50)
    object_type = models.CharField(max_length=50)
    object_id = models.CharField(max_length=50, blank=True)
    description = models.TextField("nima o'zgardi")
    data = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "o'zgarish"
        verbose_name_plural = "o'zgarishlar tarixi"

    def __str__(self):
        return f"{self.created_at:%Y-%m-%d %H:%M} {self.action}: {self.description}"


def log(user, action, obj, description, data=None):
    return AuditLog.objects.create(
        user=user if user and user.is_authenticated else None,
        action=action,
        object_type=obj.__class__.__name__,
        object_id=str(obj.pk),
        description=description,
        data=data or {},
    )
