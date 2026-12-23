import hashlib
import hmac
import json
import time
from urllib.parse import urlencode

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.attendance.models import Attendance
from apps.children.models import ParentLink
from apps.telegram_bot.webapp import verify_init_data

from .test_stage1 import Base

TOKEN = "123:TEST"


def sign(user_id, token=TOKEN, auth_date=None):
    data = {"auth_date": str(auth_date or int(time.time())), "query_id": "x", "user": json.dumps({"id": user_id, "first_name": "Ota"})}
    check = "\n".join(f"{k}={v}" for k, v in sorted(data.items()))
    secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    data["hash"] = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    return urlencode(data)


@override_settings(TELEGRAM_BOT_TOKEN=TOKEN)
class WebAppTests(Base):
    def setUp(self):
        super().setUp()
        ParentLink.objects.create(child=self.child, chat_id=777)

    def get(self, url, init):
        return APIClient(SERVER_NAME="localhost").get(url, HTTP_X_TELEGRAM_INIT_DATA=init)

    def test_signature(self):
        self.assertEqual(verify_init_data(sign(777))["id"], 777)
        self.assertIsNone(verify_init_data(sign(777, token="boshqa")))
        self.assertIsNone(verify_init_data(sign(777).replace("777", "778")))
        self.assertIsNone(verify_init_data(sign(777, auth_date=int(time.time()) - 2 * 86400)))

    def test_parent_sees_only_own_child(self):
        self.assertEqual(self.get("/api/parent/", "").status_code, 403)
        r = self.get("/api/parent/", sign(777))
        self.assertEqual([c["id"] for c in r.data["children"]], [self.child.id])
        self.assertEqual(self.get("/api/parent/", sign(999)).data["children"], [])
        self.assertEqual(self.get(f"/api/parent/child/{self.child.id}/", sign(999)).status_code, 404)

    def test_child_details_hide_note(self):
        Attendance.objects.create(child=self.child, date=timezone.localdate(), status="present", summary="Yaxshi", note="MAXFIY")
        r = self.get(f"/api/parent/child/{self.child.id}/", sign(777))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["today"]["summary"], "Yaxshi")
        self.assertNotIn("MAXFIY", json.dumps(r.data, default=str))
        self.assertEqual(r.data["month"]["present"], 1)
        self.assertGreater(r.data["payments"]["debt"], 0)
