"""Tests for the web API that need no camera and no face photos (they are skipped if the server libraries are missing)."""
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "ai_engine"))
os.environ["ATTENDANCE_DATA"] = tempfile.mkdtemp()
os.environ["ATTENDANCE_API_URL"] = ""
try:
    from fastapi.testclient import TestClient
    import server
except Exception as exc:  # noqa: BLE001 - optional libraries (fastapi, httpx, dlib) not installed
    raise unittest.SkipTest(f"server libraries not available: {exc}")


class TestApi(unittest.TestCase):
    def setUp(self):
        self.c = TestClient(server.app)

    def test_health_and_empty_lists(self):
        h = self.c.get("/api/health").json()
        self.assertTrue(h["ok"])
        self.assertEqual(self.c.get("/api/people").json(), [])
        self.assertEqual(self.c.get("/api/sessions").json(), [])
        self.assertEqual(self.c.get("/api/session").json(), {"running": False})

    def test_enrolment_needs_consent_and_a_readable_image(self):
        r = self.c.post("/api/people", data={"name": "X", "consent": "false"}, files={"photo": ("a.jpg", b"x", "image/jpeg")})
        self.assertEqual(r.status_code, 400)
        r = self.c.post("/api/people", data={"name": "X", "consent": "true"}, files={"photo": ("a.jpg", b"not an image", "image/jpeg")})
        self.assertEqual(r.status_code, 400)

    def test_a_class_cannot_start_without_people(self):
        r = self.c.post("/api/session/start", data={"duration": "60", "min_seen": "30"})
        self.assertEqual(r.status_code, 400)

    def test_csv_header_and_cors_for_private_network(self):
        self.assertTrue(self.c.get("/api/sessions.csv").text.startswith("date,class,start,end,name"))
        r = self.c.options("/api/people", headers={"Origin": "https://example.github.io", "Access-Control-Request-Method": "GET", "Access-Control-Request-Private-Network": "true"})
        self.assertEqual(r.headers.get("access-control-allow-private-network"), "true")


if __name__ == "__main__":
    unittest.main()
