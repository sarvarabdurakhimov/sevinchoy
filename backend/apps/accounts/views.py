from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import User
from .permissions import ModulePermission
from .serializers import MeSerializer, UserSerializer


@api_view(["POST"])
@permission_classes([AllowAny])
def login(request):
    username = (request.data.get("username") or "").strip()
    password = request.data.get("password") or ""
    error = Response({"detail": "Login yoki parol noto'g'ri."}, status=status.HTTP_400_BAD_REQUEST)

    user = User.objects.filter(username=username).first()
    if not user:
        return error

    now = timezone.now()
    if user.locked_until and user.locked_until > now:
        minutes = int((user.locked_until - now).total_seconds() // 60) + 1
        return Response(
            {"detail": f"Ko'p marta noto'g'ri parol kiritildi. {minutes} daqiqadan keyin urinib ko'ring."},
            status=status.HTTP_423_LOCKED,
        )

    if not user.check_password(password):
        user.failed_attempts += 1
        if user.failed_attempts >= settings.LOGIN_MAX_ATTEMPTS:
            user.failed_attempts = 0
            user.locked_until = now + timedelta(minutes=settings.LOGIN_LOCK_MINUTES)
            user.save(update_fields=["failed_attempts", "locked_until"])
            return Response(
                {"detail": f"Ketma-ket {settings.LOGIN_MAX_ATTEMPTS} marta noto'g'ri parol. "
                           f"Kirish {settings.LOGIN_LOCK_MINUTES} daqiqaga bloklandi."},
                status=status.HTTP_423_LOCKED,
            )
        user.save(update_fields=["failed_attempts"])
        return error

    if not user.is_active:
        return Response({"detail": "Foydalanuvchi faol emas."}, status=status.HTTP_403_FORBIDDEN)

    user.failed_attempts = 0
    user.locked_until = None
    user.last_login = now
    user.save(update_fields=["failed_attempts", "locked_until", "last_login"])
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": MeSerializer(user).data})


@api_view(["POST"])
def logout(request):
    Token.objects.filter(user=request.user).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["POST"])
def change_password(request):
    """Har bir foydalanuvchi o'z parolini o'zgartiradi."""
    from django.contrib.auth.password_validation import validate_password
    from django.core.exceptions import ValidationError

    old = request.data.get("old_password") or ""
    new = request.data.get("new_password") or ""
    if not request.user.check_password(old):
        return Response({"old_password": ["Joriy parol noto'g'ri."]}, status=status.HTTP_400_BAD_REQUEST)
    try:
        validate_password(new, request.user)
    except ValidationError:
        return Response({"new_password": ["Kamida 6 belgi."]}, status=status.HTTP_400_BAD_REQUEST)
    request.user.set_password(new)
    request.user.save(update_fields=["password"])
    return Response({"detail": "Parol o'zgartirildi."})


@api_view(["GET"])
def me(request):
    return Response(MeSerializer(request.user).data)


class UserViewSet(viewsets.ModelViewSet):
    """TZ 2: loginlarni faqat direktor yaratadi va o'chiradi."""

    module = "users"
    permission_classes = [ModulePermission]
    serializer_class = UserSerializer
    queryset = User.objects.order_by("role", "last_name", "first_name")

    def perform_update(self, serializer):
        user = serializer.save()
        if not user.is_active:
            Token.objects.filter(user=user).delete()

    def destroy(self, request, *args, **kwargs):
        if self.get_object() == request.user:
            return Response({"detail": "O'zingizni o'chira olmaysiz."}, status=status.HTTP_400_BAD_REQUEST)
        return super().destroy(request, *args, **kwargs)
