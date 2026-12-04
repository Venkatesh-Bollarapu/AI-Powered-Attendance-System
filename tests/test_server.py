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


class TestAccessCode(unittest.TestCase):
    """With ATTENDANCE_KEY set, the API shows faces and names only to people who know the code."""

    def setUp(self):
        self.c = TestClient(server.app)
        self._old = server.ACCESS_KEY
        server.ACCESS_KEY = "secret-code"

    def tearDown(self):
        server.ACCESS_KEY = self._old

    def test_health_is_open_and_says_it_is_locked(self):
        h = self.c.get("/api/health").json()
        self.assertTrue(h["ok"])
        self.assertTrue(h["locked"])

    def test_everything_else_needs_the_code(self):
        for path in ("/api/auth", "/api/people", "/api/sessions", "/api/sessions.csv"):
            self.assertEqual(self.c.get(path).status_code, 401, path)
        self.assertEqual(self.c.get("/api/people", headers={"X-Access-Key": "wrong"}).status_code, 401)
        self.assertEqual(self.c.get("/api/people", headers={"X-Access-Key": "secret-code"}).status_code, 200)
        self.assertEqual(self.c.get("/api/auth", headers={"X-Access-Key": "secret-code"}).json(), {"ok": True})

    def test_the_401_answer_still_carries_cors_headers(self):
        r = self.c.get("/api/people", headers={"Origin": "https://example.github.io"})
        self.assertEqual(r.status_code, 401)
        self.assertEqual(r.headers.get("access-control-allow-origin"), "*")

    def test_preflight_is_not_blocked(self):
        r = self.c.options("/api/people", headers={"Origin": "https://example.github.io", "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "x-access-key"})
        self.assertEqual(r.status_code, 200)

    def test_code_with_odd_characters_does_not_crash(self):
        self.assertEqual(self.c.get("/api/people", headers={"X-Access-Key": "caf\xe9".encode("latin-1")}).status_code, 401)
