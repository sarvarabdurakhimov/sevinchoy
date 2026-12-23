"""TZ 2: rollar bo'yicha huquqlar jadvali.

"rw" — ko'rish va o'zgartirish, "r" — faqat ko'rish, jadvalda yo'q — kirish yo'q.
Huquqlar faqat backend'da tekshiriladi; veb-ilova ularni faqat ko'rsatadi.
"""

from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import Role

D, A, C, T = Role.DIRECTOR, Role.ACCOUNTANT, Role.COOK, Role.TEACHER

PERMISSIONS = {
    "children": {D: "rw", A: "rw", T: "r"},
    "attendance": {D: "rw", T: "rw", A: "r"},
    "staff": {D: "rw", A: "rw"},
    "payroll": {D: "rw", A: "rw"},
    "finance": {D: "rw", A: "rw"},
    "kitchen": {D: "rw", C: "rw", A: "r"},
    "dishes": {D: "rw", C: "rw", A: "r", T: "r"},
    "menu": {D: "rw", C: "rw", A: "r", T: "r"},
    "users": {D: "rw"},
    "settings": {D: "rw"},
    "audit": {D: "r"},
    "schedule": {D: "rw", A: "r", C: "r", T: "r"},
    "album": {D: "rw", T: "rw", C: "rw", A: "r"},
    "requests": {D: "rw", T: "rw"},
    "stats": {D: "r", A: "r"},
}


def access(user, module):
    if not user or not user.is_authenticated:
        return None
    return PERMISSIONS.get(module, {}).get(user.role)


class ModulePermission(BasePermission):
    """View'da `module = "children"` kabi belgilanadi."""

    message = "Bu bo'limga ruxsatingiz yo'q."

    def has_permission(self, request, view):
        level = access(request.user, getattr(view, "module", None))
        if level is None:
            return False
        if request.method in SAFE_METHODS:
            return True
        if level != "rw":
            self.message = "Bu bo'limda faqat ko'rish huquqingiz bor."
            return False
        return True


def module_permission(module):
    """Bitta APIView uchun modulni belgilash yordamchisi."""

    class _Perm(ModulePermission):
        def has_permission(self, request, view):
            view.module = module
            return super().has_permission(request, view)

    return _Perm
