from datetime import date

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Role, User
from apps.attendance.models import Attendance
from apps.audit.models import AuditLog
from apps.children.models import Child, ParentLink


def make_user(username, role):
    u = User(username=username, role=role)
    u.set_password("123456")
    u.save()
    return u


def client_for(user):
    c = APIClient()
    c.force_authenticate(user)
    return c


class Base(TestCase):
    def setUp(self):
        self.director = make_user("d", Role.DIRECTOR)
        self.accountant = make_user("a", Role.ACCOUNTANT)
        self.cook = make_user("c", Role.COOK)
        self.t1 = make_user("t1", Role.TEACHER)
        self.t2 = make_user("t2", Role.TEACHER)
        self.child = Child.objects.create(
            first_name="Ali", last_name="Karimov", birth_date=date(2021, 5, 1), gender="m",
            parent_name="Karimov Aziz", phone="+998901234567", monthly_fee=1000000, joined_date=date(2026, 1, 1),
        )


class LoginTests(Base):
    def test_lockout_after_5_failures(self):
        c = APIClient()
        for _ in range(4):
            self.assertEqual(c.post("/api/auth/login/", {"username": "d", "password": "x"}).status_code, 400)
        self.assertEqual(c.post("/api/auth/login/", {"username": "d", "password": "x"}).status_code, 423)
        # To'g'ri parol bilan ham bloklangan
        self.assertEqual(c.post("/api/auth/login/", {"username": "d", "password": "123456"}).status_code, 423)

    def test_login_ok(self):
        r = APIClient().post("/api/auth/login/", {"username": "d", "password": "123456"})
        self.assertEqual(r.status_code, 200)
        self.assertIn("token", r.data)
        self.assertEqual(r.data["user"]["permissions"]["users"], "rw")


class PermissionTests(Base):
    def test_only_director_manages_users(self):
        data = {"username": "new", "password": "123456", "role": "teacher"}
        self.assertEqual(client_for(self.accountant).post("/api/users/", data).status_code, 403)
        self.assertEqual(client_for(self.director).post("/api/users/", data).status_code, 201)

    def test_short_password_rejected(self):
        r = client_for(self.director).post("/api/users/", {"username": "n", "password": "123", "role": "teacher"})
        self.assertEqual(r.status_code, 400)

    def test_children_matrix(self):
        self.assertEqual(client_for(self.t1).get("/api/children/").status_code, 200)
        self.assertEqual(client_for(self.t1).patch(f"/api/children/{self.child.id}/", {"note": "x"}).status_code, 403)
        self.assertEqual(client_for(self.cook).get("/api/children/").status_code, 403)
        self.assertEqual(client_for(self.accountant).patch(f"/api/children/{self.child.id}/", {"note": "x"}).status_code, 200)

    def test_attendance_matrix(self):
        body = {"date": str(timezone.localdate()), "items": [{"child": self.child.id, "status": "present"}]}
        self.assertEqual(client_for(self.accountant).post("/api/attendance/bulk/", body, format="json").status_code, 403)
        self.assertEqual(client_for(self.accountant).get("/api/attendance/day/").status_code, 200)
        self.assertEqual(client_for(self.cook).get("/api/attendance/day/").status_code, 403)

    def test_telegram_code_hidden_from_teacher(self):
        self.assertNotIn("telegram_code", client_for(self.t1).get(f"/api/children/{self.child.id}/").data)
        self.assertEqual(len(client_for(self.director).get(f"/api/children/{self.child.id}/").data["telegram_code"]), 8)


class ChildTests(Base):
    def test_no_delete(self):
        self.assertEqual(client_for(self.director).delete(f"/api/children/{self.child.id}/").status_code, 405)

    def test_leave(self):
        ParentLink.objects.create(child=self.child, chat_id=1)
        r = client_for(self.director).post(f"/api/children/{self.child.id}/leave/",
                                           {"left_date": "2026-06-01", "reason": "", "left_reason": "Ko'chib ketdi"})
        self.assertEqual(r.status_code, 200)
        self.child.refresh_from_db()
        self.assertFalse(self.child.is_active)
        self.assertFalse(ParentLink.objects.exists())
        self.assertTrue(AuditLog.objects.filter(action="child_leave").exists())
        left = client_for(self.director).get("/api/children/?state=left").data
        self.assertEqual(len(left), 1)

    def test_regenerate_code_removes_links(self):
        ParentLink.objects.create(child=self.child, chat_id=1)
        old = self.child.telegram_code
        r = client_for(self.director).post(f"/api/children/{self.child.id}/telegram-code/")
        self.assertNotEqual(r.data["telegram_code"], old)
        self.assertFalse(ParentLink.objects.exists())


class AttendanceTests(Base):
    def save(self, user, items):
        return client_for(user).post("/api/attendance/bulk/", {"date": str(timezone.localdate()), "items": items}, format="json")

    def test_mark_and_marked_by(self):
        r = self.save(self.t1, [{"child": self.child.id, "status": "present", "lunch": "full", "behavior": "good"}])
        self.assertEqual(r.status_code, 200)
        a = Attendance.objects.get()
        self.assertEqual(a.marked_by, self.t1)
        self.assertIsNotNone(a.arrived_at)  # vaqt avtomatik yozildi

    def test_absent_clears_meals(self):
        self.save(self.t1, [{"child": self.child.id, "status": "absent", "lunch": "full", "arrived_at": "08:00"}])
        a = Attendance.objects.get()
        self.assertEqual(a.lunch, "")
        self.assertIsNone(a.arrived_at)

    def test_no_overwrite_of_other_teacher(self):
        self.save(self.t1, [{"child": self.child.id, "status": "present"}])
        # t2 eski holatni (yozuv yo'q) ko'rgan va saqlamoqchi
        r = self.save(self.t2, [{"child": self.child.id, "status": "absent", "version": None}])
        self.assertEqual(r.status_code, 409)
        self.assertEqual(Attendance.objects.get().status, "present")
        # Yangi versiya bilan saqlasa — o'tadi
        version = r.data["conflicts"][0]["version"]
        r = self.save(self.t2, [{"child": self.child.id, "status": "absent", "version": version}])
        self.assertEqual(r.status_code, 200)
        self.assertEqual(Attendance.objects.get().marked_by, self.t2)

    def test_report(self):
        self.save(self.t1, [{"child": self.child.id, "status": "present", "lunch": "full"}])
        r = client_for(self.director).get("/api/attendance/report/").data
        self.assertEqual(r["present_count"], 1)
        self.assertEqual(r["meals"]["lunch"]["full"], 1)


class AccountExtraTests(Base):
    def test_change_password(self):
        c = client_for(self.t1)
        self.assertEqual(c.post("/api/auth/password/", {"old_password": "x", "new_password": "1234567"}).status_code, 400)
        self.assertEqual(c.post("/api/auth/password/", {"old_password": "123456", "new_password": "12"}).status_code, 400)
        self.assertEqual(c.post("/api/auth/password/", {"old_password": "123456", "new_password": "yangi123"}).status_code, 200)
        self.t1.refresh_from_db()
        self.assertTrue(self.t1.check_password("yangi123"))

    def test_audit_only_director(self):
        client_for(self.director).post(f"/api/children/{self.child.id}/leave/", {"left_date": "2026-06-01", "left_reason": "x"})
        self.assertEqual(client_for(self.accountant).get("/api/audit/").status_code, 403)
        r = client_for(self.director).get("/api/audit/?action=child_leave")
        self.assertEqual(r.data["total"], 1)
        self.assertEqual(r.data["rows"][0]["action_display"], "Bola chiqarildi")
