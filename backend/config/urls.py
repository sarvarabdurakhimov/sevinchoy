from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.accounts import views as accounts
from apps.attendance import views as attendance
from apps.audit.views import audit_list
from apps.children.views import ChildViewSet
from apps.core import views as core
from apps.finance import views as finance
from apps.kitchen import views as kitchen
from apps.staff import views as staff
from apps.telegram_bot import webapp
from apps.album.views import PhotoViewSet
from apps.arizalar.views import RequestViewSet
from apps.payments import views as payments
from django.conf import settings
from django.urls import re_path
from django.views.static import serve

router = DefaultRouter()
router.register("users", accounts.UserViewSet, basename="user")
router.register("children", ChildViewSet, basename="child")
router.register("schedule", core.ScheduleViewSet, basename="schedule")
router.register("album", PhotoViewSet, basename="photo")
router.register("requests", RequestViewSet, basename="request")
router.register("staff", staff.StaffViewSet, basename="staff")
router.register("payroll", staff.PayrollViewSet, basename="payroll")
router.register("finance/invoices", finance.FeeInvoiceViewSet, basename="invoice")
router.register("finance/payments", finance.FeePaymentViewSet, basename="payment")
router.register("finance/incomes", finance.IncomeViewSet, basename="income")
router.register("finance/expense-categories", finance.ExpenseCategoryViewSet, basename="expense-category")
router.register("finance/expenses", finance.ExpenseViewSet, basename="expense")
router.register("kitchen/ingredients", kitchen.IngredientViewSet, basename="ingredient")
router.register("kitchen/stock-in", kitchen.StockInViewSet, basename="stock-in")
router.register("kitchen/stock-out", kitchen.StockOutViewSet, basename="stock-out")
router.register("kitchen/meals", kitchen.MealViewSet, basename="meal")
router.register("dishes", kitchen.DishViewSet, basename="dish")
router.register("menu", kitchen.MenuItemViewSet, basename="menu")

api = [
    path("auth/login/", accounts.login),
    path("auth/logout/", accounts.logout),
    path("auth/me/", accounts.me),
    path("auth/password/", accounts.change_password),
    path("audit/", audit_list),
    path("settings/", core.settings_view),
    path("dashboard/", core.dashboard),
    path("attendance/day/", attendance.day),
    path("attendance/bulk/", attendance.bulk_save),
    path("attendance/report/", attendance.report),
    path("attendance/monthly/", attendance.monthly),
    path("staff-worklog/day/", staff.worklog_day),
    path("staff-worklog/bulk/", staff.worklog_bulk),
    path("staff-worklog/monthly/", staff.worklog_monthly),
    path("payroll-reminders/", staff.reminders),
    path("finance/fees/", finance.fees),
    path("finance/debtors/", finance.debtors),
    path("finance/profit/", finance.profit),
    path("kitchen/suggest/", kitchen.meal_suggest),
    path("kitchen/report/", kitchen.kitchen_report),
    path("parent/", webapp.parent_home),
    path("parent/child/<int:child_id>/", webapp.parent_child),
    path("parent/requests/", webapp.parent_requests),
    path("notifications/", core.notifications),
    path("stats/", core.stats),
    path("pay/payme/", payments.payme),
    path("pay/click/prepare/", payments.click_prepare),
    path("pay/click/complete/", payments.click_complete),
    path("parent/pay/<int:child_id>/", payments.parent_pay_links),
    path("", include(router.urls)),
]

urlpatterns = [
    re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT}),
    path("admin/", admin.site.urls),
    path("api/", include(api)),
]
