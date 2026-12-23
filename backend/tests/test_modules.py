from datetime import date
from decimal import Decimal

from django.utils import timezone

from apps.accounts.models import Role
from apps.attendance.models import Attendance
from apps.finance.models import Expense, FeeInvoice
from apps.kitchen.models import Dish, DishIngredient, Ingredient
from apps.staff.models import Staff

from .test_stage1 import Base, client_for


class RolePermissionTests(Base):
    def test_matrix(self):
        cases = [
            (self.cook, "/api/finance/fees/", 403),
            (self.teacher_or(), "/api/payroll/", 403),
            (self.accountant, "/api/finance/fees/", 200),
            (self.accountant, "/api/kitchen/ingredients/", 200),
            (self.teacher_or(), "/api/menu/?from=2026-12-01", 200),
            (self.cook, "/api/staff/", 403),
            (self.cook, "/api/kitchen/suggest/", 200),
        ]
        for user, url, code in cases:
            self.assertEqual(client_for(user).get(url).status_code, code, (user.role, url))
        # buxgalter oshxonada faqat ko'radi, tarbiyachi menyuda faqat ko'radi
        self.assertEqual(client_for(self.accountant).post("/api/kitchen/ingredients/", {"name": "Un"}).status_code, 403)
        self.assertEqual(client_for(self.t1).post("/api/menu/", {}).status_code, 403)

    def teacher_or(self):
        return self.t1

    def test_dashboard_sections(self):
        self.assertIn("finance", client_for(self.accountant).get("/api/dashboard/").data)
        self.assertNotIn("finance", client_for(self.t1).get("/api/dashboard/").data)
        self.assertIn("kitchen", client_for(self.cook).get("/api/dashboard/").data)
        self.assertNotIn("kitchen", client_for(self.t1).get("/api/dashboard/").data)


class FinanceTests(Base):
    def test_invoices_debt_and_profit(self):
        c = client_for(self.accountant)
        r = c.get("/api/finance/fees/?month=2026-02")
        self.assertEqual(r.data["total"], 1000000)
        self.assertEqual(FeeInvoice.objects.count(), 1)
        c.post("/api/finance/payments/", {"child": self.child.id, "month": "2026-02", "amount": 400000, "date": "2026-02-10"})
        debt = c.get("/api/finance/debtors/?month=2026-03").data
        self.assertEqual(debt["total"], 1600000)  # 2 oy hisob − 400 000
        self.assertEqual(debt["rows"][0]["months"], 2)
        c.post("/api/finance/expenses/", {"date": "2026-02-11", "category": 1, "amount": 100000})
        p = c.get("/api/finance/profit/?month=2026-02").data
        self.assertEqual(p["profit"], 300000)


class PayrollTests(Base):
    def test_pay_creates_salary_expense(self):
        s = Staff.objects.create(full_name="X", position="Tarbiyachi", salary=3000000, hired_date=date(2026, 1, 1))
        c = client_for(self.accountant)
        pr = c.get("/api/payroll/?month=2026-12").data[0]
        self.assertEqual(c.patch(f"/api/payroll/{pr['id']}/", {"bonus": 500000}).status_code, 400)  # izohsiz
        c.patch(f"/api/payroll/{pr['id']}/", {"bonus": 500000, "note": "Bayram"})
        r = c.post(f"/api/payroll/{pr['id']}/pay/", {"kind": "advance", "date": "2026-12-10", "amount": 1000000})
        self.assertEqual(r.data["remaining"], 2500000)
        self.assertEqual(r.data["status"], "partial")
        e = Expense.objects.get()
        self.assertEqual((e.category.name, e.amount, e.source), ("Maosh", 1000000, "payroll"))
        self.assertEqual(c.post(f"/api/payroll/{pr['id']}/pay/", {"kind": "salary", "date": "2026-12-10", "amount": 9000000}).status_code, 400)
        self.assertEqual(s.payrolls.count(), 1)


class KitchenTests(Base):
    def test_stock_meal_and_cost(self):
        c = client_for(self.cook)
        rice = Ingredient.objects.create(name="Guruch", unit="kg")
        c.post("/api/kitchen/stock-in/", {"ingredient": rice.id, "date": "2026-12-01", "quantity": "10", "price": 15000})
        e = Expense.objects.get()
        self.assertEqual((e.category.name, e.amount), ("Oziq-ovqat", 150000))
        dish = Dish.objects.create(name="Palov", meal_time="lunch")
        DishIngredient.objects.create(dish=dish, ingredient=rice, quantity=Decimal("0.1"))
        today = timezone.localdate()
        Attendance.objects.create(child=self.child, date=today, status="present")
        sug = c.get("/api/kitchen/suggest/").data
        self.assertEqual(sug["portions"], 1)
        r = c.post("/api/kitchen/meals/", {"date": str(today), "dish": dish.id, "portions": 20}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(rice.stock, Decimal("8"))
        # tuzatish: haqiqiy sarf 2.5 kg
        c.post(f"/api/kitchen/meals/{r.data['id']}/adjust/", {"portions": 20, "items": [{"ingredient": rice.id, "quantity": "2.5"}]}, format="json")
        self.assertEqual(rice.stock, Decimal("7.5"))
        rep = c.get(f"/api/kitchen/report/?date={today}").data
        self.assertEqual(rep["total"], 37500)
        self.assertEqual(rep["per_child"], 37500)
        # omborda yetmasa — rad etiladi
        r = c.post("/api/kitchen/meals/", {"date": str(today), "dish": dish.id, "portions": 1000}, format="json")
        self.assertEqual(r.status_code, 400)



class ScheduleAlbumTests(Base):
    """Kelmaslik sababi, kun tartibi, albom."""

    def test_absence_reason(self):
        client_for(self.director).post("/api/attendance/bulk/", {"date": str(timezone.localdate()), "items": [
            {"child": self.child.id, "status": "absent", "absence_reason": "sick"}]}, format="json")
        self.assertEqual(Attendance.objects.get(child=self.child).absence_reason, "sick")
        # "keldi" bo'lsa sabab tozalanadi
        a = Attendance.objects.get(child=self.child)
        client_for(self.director).post("/api/attendance/bulk/", {"date": str(timezone.localdate()), "items": [
            {"child": self.child.id, "status": "present", "absence_reason": "sick", "version": a.updated_at.isoformat()}]}, format="json")
        self.assertEqual(Attendance.objects.get(child=self.child).absence_reason, "")

    def test_schedule(self):
        r = client_for(self.director).post("/api/schedule/", {"start": "09:00", "end": "08:00", "title": "A"})
        self.assertEqual(r.status_code, 400)
        self.assertEqual(client_for(self.director).post("/api/schedule/", {"start": "08:00", "end": "09:00", "title": "A"}).status_code, 201)
        self.assertEqual(client_for(self.cook).get("/api/schedule/").status_code, 200)
        self.assertEqual(client_for(self.cook).post("/api/schedule/", {"start": "08:00", "title": "B"}).status_code, 403)

    def test_album_upload_notifies_parents(self):
        import io
        import tempfile

        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings
        from PIL import Image

        from apps.children.models import ParentLink
        from apps.telegram_bot.models import BotMessage

        ParentLink.objects.create(child=self.child, chat_id=1)
        buf = io.BytesIO()
        Image.new("RGB", (10, 10)).save(buf, "JPEG")
        img = lambda: SimpleUploadedFile("a.jpg", buf.getvalue(), content_type="image/jpeg")
        with tempfile.TemporaryDirectory() as tmp, override_settings(MEDIA_ROOT=tmp):
            r = client_for(self.t1).post("/api/album/", {"image": img(), "caption": "Sayr"}, format="multipart")
            self.assertEqual(r.status_code, 201, r.data)
            self.assertEqual(list(BotMessage.objects.filter(kind="photo").values_list("chat_id", flat=True)), [1])
            bad = SimpleUploadedFile("a.jpg", b"not image", content_type="image/jpeg")
            self.assertEqual(client_for(self.t1).post("/api/album/", {"image": bad}, format="multipart").status_code, 400)
            self.assertEqual(client_for(self.accountant).post("/api/album/", {"image": img()}, format="multipart").status_code, 403)
