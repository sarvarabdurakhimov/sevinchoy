from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from django.utils import timezone

from apps.attendance.models import Attendance
from apps.children.models import Child, ParentLink
from apps.core.models import KindergartenSettings
from apps.finance.models import FeePayment
from apps.telegram_bot import services as s
from apps.telegram_bot.models import BotMessage, JobRun

from .test_stage1 import Base, client_for

TZ = ZoneInfo("Asia/Tashkent")


class LinkTests(Base):
    def test_code_and_phone(self):
        self.assertIsNone(s.find_child_by_code("XXXXXXXX"))
        self.assertEqual(s.find_child_by_code(self.child.telegram_code.lower()), self.child)
        ok, _ = s.link_parent(self.child.id, 555, "+998 99 000 00 00")
        self.assertFalse(ok)
        ok, _ = s.link_parent(self.child.id, 555, "998901234567")  # +998901234567 bilan mos
        self.assertTrue(ok)
        s.link_parent(self.child.id, 555, "998901234567")  # takror — xato emas
        self.assertEqual(ParentLink.objects.count(), 1)
        self.assertEqual(s.children_for_chat(555), [self.child])

    def test_left_child_not_visible(self):
        ParentLink.objects.create(child=self.child, chat_id=1)
        self.child.left_date = date(2026, 6, 1)
        self.child.save()
        self.assertEqual(s.children_for_chat(1), [])
        self.assertIsNone(s.find_child_by_code(self.child.telegram_code))


class TextTests(Base):
    def test_internal_note_hidden(self):
        Attendance.objects.create(child=self.child, date=timezone.localdate(), status="present", lunch="full",
                                  summary="Rasm chizdi", note="MAXFIY")
        t = s.text_today(self.child)
        self.assertIn("Rasm chizdi", t)
        self.assertIn("to'liq yedi", t)
        self.assertNotIn("MAXFIY", t)

    def test_payments(self):
        t = s.text_payments(self.child)
        self.assertIn("Qarz", t)


class QueueTests(Base):
    def setUp(self):
        super().setUp()
        ParentLink.objects.create(child=self.child, chat_id=111)
        ParentLink.objects.create(child=self.child, chat_id=222)

    def test_arrived_on_marking(self):
        body = {"date": str(timezone.localdate()), "items": [{"child": self.child.id, "status": "present", "arrived_at": "08:15"}]}
        client_for(self.t1).post("/api/attendance/bulk/", body, format="json")
        self.assertEqual(BotMessage.objects.filter(kind="arrived").count(), 2)
        self.assertIn("08:15", BotMessage.objects.first().text)

    def test_retry_and_permanent_fail(self):
        s.enqueue_for_child(self.child, "x")
        m1, m2 = BotMessage.objects.all()
        s.mark_failed(m1.id, "network")
        m1.refresh_from_db()
        self.assertEqual(m1.status, "pending")
        self.assertGreater(m1.next_try_at, timezone.now())
        self.assertNotIn(m1, s.due_messages())
        s.mark_failed(m2.id, "blocked", permanent=True)
        m2.refresh_from_db()
        self.assertEqual(m2.status, "failed")

    def test_jobs_once_per_day_and_window(self):
        d = timezone.localdate()
        other = Child.objects.create(first_name="Vali", last_name="Aliyev", birth_date=date(2021, 1, 1), gender="m",
                                     parent_name="x", phone="+998900000000", monthly_fee=1, joined_date=date(2026, 1, 1))
        ParentLink.objects.create(child=other, chat_id=333)
        # Bugun hech kim belgilanmagan — dam olish kuni, xabar yo'q
        self.assertEqual(s.job_absent(d), 0)
        Attendance.objects.create(child=self.child, date=d, status="present")
        at_10 = datetime.combine(d, time(10, 5), tzinfo=TZ)
        done = s.run_due_jobs(at_10)
        self.assertEqual(done["absent"], 1)  # faqat Vali (belgilanmagan)
        self.assertEqual(s.run_due_jobs(at_10), {})  # ikkinchi marta yo'q
        # 2 soatdan keyin ishga tushsa — eski xabar yuborilmaydi
        late = datetime.combine(d, time(20, 0), tzinfo=TZ)
        self.assertNotIn("report", s.run_due_jobs(late))
        self.assertFalse(JobRun.objects.filter(job="report").exists())

    def test_daily_report(self):
        d = timezone.localdate()
        Attendance.objects.create(child=self.child, date=d, status="present", summary="Yaxshi kun")
        self.assertEqual(s.job_daily_report(d), 2)
        self.assertIn("Yaxshi kun", BotMessage.objects.first().text)

    def test_fee_reminder(self):
        st = KindergartenSettings.load()
        st.fee_due_day, st.fee_reminder_days = 10, 3
        st.save()
        self.assertEqual(s.job_fee_reminder(date(2026, 12, 5)), 0)  # eslatish kuni emas
        self.assertEqual(s.job_fee_reminder(date(2026, 12, 7)), 2)  # 3 kun oldin
        FeePayment.objects.create(child=self.child, month=date(2026, 1, 1), amount=10 ** 9, date=date(2026, 12, 8))
        self.assertEqual(s.job_fee_reminder(date(2026, 12, 10)), 0)  # qarz yo'q
