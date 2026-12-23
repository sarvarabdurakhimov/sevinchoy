from django.db import transaction
from django.db.models import Q
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import ModulePermission, access
from apps.audit.models import log

from .models import Child, generate_telegram_code
from .serializers import ChildDetailSerializer, ChildLeaveSerializer, ChildSerializer


class ChildViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin,
                   mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """TZ 3.1. O'chirish yo'q — faqat chiqarish (leave)."""

    module = "children"
    permission_classes = [ModulePermission]

    def get_queryset(self):
        qs = Child.objects.all()
        if self.action == "list":
            state = self.request.query_params.get("state", "active")
            qs = qs.left().order_by("-left_date") if state == "left" else qs.active()
            q = self.request.query_params.get("q", "").strip()
            if q:
                qs = qs.filter(Q(first_name__icontains=q) | Q(last_name__icontains=q)
                               | Q(parent_name__icontains=q) | Q(phone__icontains=q))
        return qs

    def get_serializer_class(self):
        return ChildDetailSerializer if self.action == "retrieve" else ChildSerializer

    def retrieve(self, request, *args, **kwargs):
        data = self.get_serializer(self.get_object()).data
        # Telegram kodi faqat o'zgartirish huquqi borlarga (direktor, buxgalter) ko'rinadi
        if access(request.user, "children") == "rw":
            data["telegram_code"] = self.get_object().telegram_code
        return Response(data)

    @action(detail=True, methods=["post"])
    def leave(self, request, pk=None):
        """Ketgan sana va sabab yoziladi, Telegram ulanishlari o'chadi, AuditLog'ga yoziladi."""
        child = self.get_object()
        if not child.is_active:
            return Response({"detail": "Bola allaqachon chiqarilgan."}, status=status.HTTP_400_BAD_REQUEST)
        s = ChildLeaveSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        if s.validated_data["left_date"] < child.joined_date:
            return Response({"left_date": ["Ketgan sana kelgan sanadan oldin bo'lishi mumkin emas."]},
                            status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            child.left_date = s.validated_data["left_date"]
            child.left_reason = s.validated_data["left_reason"]
            child.save(update_fields=["left_date", "left_reason", "updated_at"])
            links = child.parent_links.count()
            child.parent_links.all().delete()
            log(request.user, "child_leave", child,
                f"{child.full_name} chiqarildi ({child.left_date:%d.%m.%Y}): {child.left_reason}",
                {"left_date": str(child.left_date), "reason": child.left_reason, "removed_links": links})
        return Response(ChildDetailSerializer(child).data)

    @action(detail=True, methods=["post"], url_path="telegram-code")
    def regenerate_code(self, request, pk=None):
        """TZ 3.8: kodni yangilash, eski ulanishlar bekor qilinadi."""
        child = self.get_object()
        if not child.is_active:
            return Response({"detail": "Ketgan bola uchun kod yaratilmaydi."}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            child.telegram_code = generate_telegram_code()
            child.save(update_fields=["telegram_code", "updated_at"])
            child.parent_links.all().delete()
            log(request.user, "telegram_code_reset", child, f"{child.full_name}: Telegram kodi yangilandi")
        return Response({"telegram_code": child.telegram_code})

