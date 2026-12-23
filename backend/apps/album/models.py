import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone


def photo_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "jpg"
    # Taxmin qilib bo'lmaydigan nom — havolani bilmagan odam rasmni ocholmaydi
    return f"album/{instance.created_at:%Y/%m}/{uuid.uuid4().hex}.{ext}"


class Photo(models.Model):
    """Albom: tarbiyachi yoki oshpaz rasm yuklaydi, ota-onalarga botda boradi."""

    image = models.ImageField("rasm", upload_to=photo_path)
    caption = models.CharField("izoh", max_length=300, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(default=timezone.now)
    sent_count = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["-created_at"]
