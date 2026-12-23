import base64
import hashlib
from datetime import timedelta

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.arizalar.models import ParentRequest
from apps.attendance.models import Attendance
from apps.children.models import ParentLink
from apps.finance.models import FeePayment
from apps.payments.models import OnlinePayment
from apps.telegram_bot.models import BotMessage

from .test_stage1 import Base, client_for
from .test_webapp import TOKEN, sign


@override_settings(TELEGRAM_BOT_TOKEN=TOKEN)
class RequestTests(Base):
    def setUp(self):
        super().setUp()
        ParentLink.objects.create(child=self.child, chat_id=777)
        self.parent = APIClient(HTTP_X_TELEGRAM_INIT_DATA=sign(777))

    def test_parent_absence_request_flow(self):
        tomorrow = timezone.localdate() + timedelta(days=1)
        r = self.parent.post("/api/parent/requests/", {"child": self.child.id, "kind": "absence",
                                                       "date_from": str(tomorrow), "reason": "sick"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        # o'tgan sana bo'lmaydi, begona bola bo'lmaydi
        bad = self.parent.post("/api/parent/requests/", {"child": self.child.id, "kind": "absence",
                                                         "date_from": str(tomorrow - timedelta(days=5)), "reason": "sick"}, format="json")
        self.assertEqual(bad.status_code, 400)
        other = APIClient(HTTP_X_TELEGRAM_INIT_DATA=sign(999))
        self.assertEqual(other.post("/api/parent/requests/", {"child": self.child.id, "kind": "other", "text": "x"}, format="json").status_code, 404)
        # tarbiyachi qabul qiladi -> ota-onaga xabar
        rid = r.data["id"]
        self.assertEqual(client_for(self.cook).post(f"/api/requests/{rid}/accept/").status_code, 403)
        a = client_for(self.t1).post(f"/api/requests/{rid}/accept/", {"answer": "Sog'ayib keting"})
        self.assertEqual(a.data["status"], "accepted")
        self.assertTrue(BotMessage.objects.filter(chat_id=777, kind="request").exists())
        self.assertEqual(client_for(self.t1).post(f"/api/requests/{rid}/reject/").status_code, 400)
        self.assertEqual(len(self.parent.get("/api/parent/requests/").data), 1)

    def test_attendance_day_shows_request(self):
        today = timezone.localdate()
        ParentRequest.objects.create(child=self.child, chat_id=777, kind="absence", date_from=today - timedelta(days=1),
                                     date_to=today + timedelta(days=1), reason="sick")
        row = client_for(self.t1).get("/api/attendance/day/").data["rows"][0]
        self.assertEqual(row["request"]["reason"], "sick")


class AllergyNotificationStatsTests(Base):
    def test_kitchen_sees_allergies_of_present(self):
        self.child.allergies = "Sut"
        self.child.save()
        self.assertEqual(client_for(self.cook).get("/api/kitchen/suggest/").data["allergies"], [])
        Attendance.objects.create(child=self.child, date=timezone.localdate(), status="present")
        self.assertEqual(client_for(self.cook).get("/api/kitchen/suggest/").data["allergies"][0]["allergies"], "Sut")

    def test_notifications_by_role(self):
        ParentRequest.objects.create(child=self.child, chat_id=1, kind="other", text="x")
        d = client_for(self.director).get("/api/notifications/").data
        self.assertIn("requests", [i["key"] for i in d["items"]])
        c = client_for(self.cook).get("/api/notifications/").data
        self.assertNotIn("requests", [i["key"] for i in c["items"]])
        self.assertNotIn("debts", [i["key"] for i in c["items"]])

    def test_stats(self):
        self.assertEqual(client_for(self.t1).get("/api/stats/").status_code, 403)
        r = client_for(self.accountant).get("/api/stats/?months=6")
        self.assertEqual(len(r.data["months"]), 6)
        self.assertEqual(r.data["months"][-1]["children"], 1)


@override_settings(PAYME_MERCHANT_ID="m1", PAYME_KEY="secret", CLICK_SERVICE_ID="1", CLICK_MERCHANT_ID="2", CLICK_SECRET_KEY="ck")
class PaymentTests(Base):
    def payme(self, method, params, key="secret"):
        auth = "Basic " + base64.b64encode(f"Paycom:{key}".encode()).decode()
        return APIClient().post("/api/pay/payme/", {"jsonrpc": "2.0", "id": 1, "method": method, "params": params},
                                format="json", HTTP_AUTHORIZATION=auth).json()

    def test_payme_full_flow(self):
        self.assertEqual(self.payme("CheckPerformTransaction", {}, key="bad")["error"]["code"], -32504)
        acc = {"child_id": str(self.child.id)}
        self.assertEqual(self.payme("CheckPerformTransaction", {"amount": 50000000, "account": {"child_id": "999"}})["error"]["code"], -31050)
        self.assertTrue(self.payme("CheckPerformTransaction", {"amount": 50000000, "account": acc})["result"]["allow"])
        now = int(timezone.now().timestamp() * 1000)
        c = self.payme("CreateTransaction", {"id": "tx1", "time": now, "amount": 150000000, "account": acc})["result"]
        self.assertEqual(c["state"], 1)
        p = self.payme("PerformTransaction", {"id": "tx1"})["result"]
        self.assertEqual(p["state"], 2)
        # 1 500 000: avval joriy oy hisobi (1 000 000), ortig'i shu oyga oldindan to'lov
        self.assertEqual(sum(FeePayment.objects.filter(child=self.child, method="payme").values_list("amount", flat=True)), 1500000)
        self.assertEqual(self.payme("PerformTransaction", {"id": "tx1"})["result"]["state"], 2)  # takror — xavfsiz
        x = self.payme("CancelTransaction", {"id": "tx1", "reason": 5})["result"]
        self.assertEqual(x["state"], -2)
        self.assertFalse(FeePayment.objects.filter(child=self.child, method="payme").exists())
        self.assertEqual(self.payme("CheckTransaction", {"id": "tx1"})["result"]["state"], -2)
        self.assertEqual(self.payme("CheckTransaction", {"id": "nope"})["error"]["code"], -31003)

    def click(self, url, p, prepare_id=""):
        parts = [p["click_trans_id"], p["service_id"], "ck", p["merchant_trans_id"], prepare_id, p["amount"], p["action"], p["sign_time"]]
        p = {**p, "sign_string": hashlib.md5("".join(parts).encode()).hexdigest()}
        if prepare_id:
            p["merchant_prepare_id"] = prepare_id
        return APIClient().post(url, p).json()

    def test_click_flow(self):
        base = {"click_trans_id": "55", "service_id": "1", "merchant_trans_id": str(self.child.id), "amount": "1000000.00",
                "sign_time": "2026-12-17 10:00:00", "error": "0"}
        bad = APIClient().post("/api/pay/click/prepare/", {**base, "action": "0", "sign_string": "x"}).json()
        self.assertEqual(bad["error"], -1)
        r = self.click("/api/pay/click/prepare/", {**base, "action": "0"})
        self.assertEqual(r["error"], 0)
        c = self.click("/api/pay/click/complete/", {**base, "action": "1"}, str(r["merchant_prepare_id"]))
        self.assertEqual(c["error"], 0)
        self.assertEqual(OnlinePayment.objects.get().state, 2)
        self.assertEqual(FeePayment.objects.get(method="click").amount, 1000000)
        again = self.click("/api/pay/click/complete/", {**base, "action": "1"}, str(r["merchant_prepare_id"]))
        self.assertEqual(again["error"], -4)

    @override_settings(TELEGRAM_BOT_TOKEN=TOKEN)
    def test_parent_pay_links(self):
        ParentLink.objects.create(child=self.child, chat_id=777)
        r = APIClient(HTTP_X_TELEGRAM_INIT_DATA=sign(777)).get(f"/api/parent/pay/{self.child.id}/")
        self.assertTrue(r.data["enabled"])
        self.assertTrue(r.data["payme"].startswith("https://checkout.paycom.uz/"))
        self.assertIn(f"transaction_param={self.child.id}", r.data["click"])
