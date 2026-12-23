from django.conf import settings
from html import escape
from rest_framework import mixins, serializers, viewsets

from apps.accounts.permissions import ModulePermission
from apps.children.models import Child, ParentLink
from apps.telegram_bot.models import BotMessage

from .models import Photo


class PhotoSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default=None)

    class Meta:
        model = Photo
        fields = ["id", "image", "url", "caption", "created_by_name", "created_at", "sent_count"]
        read_only_fields = ["created_at", "sent_count"]
        extra_kwargs = {"image": {"write_only": True}}

    def get_url(self, obj):
        return obj.image.url

    def validate_image(self, f):
        if f.size > settings.PHOTO_MAX_MB * 1024 * 1024:
            raise serializers.ValidationError(f"Rasm {settings.PHOTO_MAX_MB} MB dan katta bo'lmasin.")
        return f

def notify_parents(photo):
    """Rasm barcha faol bolalarning ota-onalariga botda boradi."""
    chats = set(ParentLink.objects.filter(child__in=Child.objects.active()).values_list("chat_id", flat=True))
    text = f"📷 {escape(photo.caption)}" if photo.caption else "📷"
    BotMessage.objects.bulk_create([BotMessage(chat_id=c, text=text, photo=photo.image.name, kind="photo") for c in chats])
    return len(chats)


class PhotoViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    module = "album"
    permission_classes = [ModulePermission]
    serializer_class = PhotoSerializer

    def get_queryset(self):
        return Photo.objects.select_related("created_by")

    def perform_create(self, serializer):
        photo = serializer.save(created_by=self.request.user)
        photo.sent_count = notify_parents(photo)
        photo.save(update_fields=["sent_count"])

    def perform_destroy(self, instance):
        BotMessage.objects.filter(photo=instance.image.name, status=BotMessage.PENDING).delete()
        instance.image.delete(save=False)
        instance.delete()
