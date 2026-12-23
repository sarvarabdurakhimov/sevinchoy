from datetime import timedelta
from html import escape

from django.utils import timezone
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import ModulePermission
from apps.telegram_bot.models import BotMessage

from .models import ParentRequest


class RequestSerializer(serializers.ModelSerializer):
    child_name = serializers.CharField(source="child.full_name", read_only=True)
    kind_display = serializers.CharField(source="get_kind_display", read_only=True)
    reason_display = serializers.CharField(source="get_reason_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    answered_by_name = serializers.CharField(source="answered_by.full_name", read_only=True, default=None)

    class Meta:
        model = ParentRequest
        fields = ["id", "child", "child_name", "parent_name", "kind", "kind_display", "date_from", "date_to", "reason",
                  "reason_display", "text", "status", "status_display", "answer", "answered_by_name", "answered_at", "created_at"]


class ParentRequestCreateSerializer(serializers.ModelSerializer):
    """Ota-ona Mini App'dan yuboradi."""

    class Meta:
        model = ParentRequest
        fields = ["child", "kind", "date_from", "date_to", "reason", "text"]

    def validate(self, a):
        today = timezone.localdate()
        if a["kind"] == ParentRequest.Kind.ABSENCE:
            if not a.get("date_from"):
                raise serializers.ValidationError({"date_from": "Sanani tanlang."})
            if a["date_from"] < today:
                raise serializers.ValidationError({"date_from": "O'tgan sana bo'lmaydi."})
            to = a.get("date_to") or a["date_from"]
            if to < a["date_from"] or to > a["date_from"] + timedelta(days=60):
                raise serializers.ValidationError({"date_to": "Sana noto'g'ri."})
            if not a.get("reason"):
                raise serializers.ValidationError({"reason": "Sababni tanlang."})
        elif not a.get("text", "").strip():
            raise serializers.ValidationError({"text": "Matnni yozing."})
        return a


class RequestViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """Xodimlar uchun: ko'rish, qabul qilish, rad etish (javob ota-onaga botda boradi)."""

    module = "requests"
    permission_classes = [ModulePermission]
    serializer_class = RequestSerializer

    def get_queryset(self):
        qs = ParentRequest.objects.select_related("child", "answered_by")
        st = self.request.query_params.get("status")
        return qs.filter(status=st) if st else qs

    def list(self, request, *args, **kwargs):
        return Response(RequestSerializer(self.get_queryset()[:200], many=True).data)

    def _answer(self, request, pk, new_status):
        r = self.get_object()
        if r.status != ParentRequest.Status.NEW:
            return Response({"detail": "Arizaga javob berilgan."}, status=status.HTTP_400_BAD_REQUEST)
        r.status = new_status
        r.answer = str(request.data.get("answer", ""))[:500]
        r.answered_by = request.user
        r.answered_at = timezone.now()
        r.save()
        icon = "✅" if new_status == ParentRequest.Status.ACCEPTED else "❌"
        text = f"{icon} <b>{escape(r.child.full_name)}</b>: arizangiz {r.get_status_display().lower()}."
        if r.answer:
            text += f"\n{escape(r.answer)}"
        BotMessage.objects.create(chat_id=r.chat_id, text=text, kind="request")
        return Response(RequestSerializer(r).data)

    @action(detail=True, methods=["post"])
    def accept(self, request, pk=None):
        return self._answer(request, pk, ParentRequest.Status.ACCEPTED)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        return self._answer(request, pk, ParentRequest.Status.REJECTED)
