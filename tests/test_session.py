"""Tests for the timed-attendance rules used by the web server (no camera, no models needed)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "ai_engine"))
from session import ClassSession, Confirmer, to_csv  # noqa: E402

PEOPLE = [{"id": "a", "name": "Asha", "roll": "21"}, {"id": "b", "name": "=cmd|x", "roll": "22"}]
T0 = 1_700_000_000.0


class TestClassSession(unittest.TestCase):
    def test_adds_up_seen_time_and_decides_present_or_absent(self):
        c = ClassSession("Maths", 60, 30, PEOPLE, started=T0)
        for i in range(1, 41):
            c.tick(["a"], now=T0 + i)
        mid = c.snapshot(T0 + 40)
        self.assertAlmostEqual(mid["rows"][0]["seconds"], 40)
        self.assertTrue(mid["rows"][0]["counted"])
        self.assertEqual(mid["rows"][1]["seconds"], 0)
        self.assertFalse(mid["over"])
        rec = c.finish(now=T0 + 60)
        self.assertEqual([r["status"] for r in rec["rows"]], ["present", "absent"])
        self.assertFalse(rec["early"])

    def test_no_credit_for_long_gaps_unknown_people_or_time_after_the_class(self):
        c = ClassSession("", 20, 10, PEOPLE, started=T0)
        c.tick(["a"], now=T0 + 60)                    # a stalled client: only the capped gap counts
        self.assertEqual(c.snapshot(T0 + 60)["rows"][0]["seconds"], 5)
        c.tick(["a", "ghost"], now=T0 + 61)
        self.assertEqual(c.snapshot(T0 + 61)["rows"][0]["seconds"], 6)
        done = c.finish(now=T0 + 90, early=True)
        self.assertEqual(done["ended"], T0 + 20)
        self.assertTrue(done["early"])
        self.assertEqual(len(done["rows"]), 2)

    def test_rejects_impossible_settings(self):
        with self.assertRaises(ValueError):
            ClassSession("", 0, 1, PEOPLE)
        with self.assertRaises(ValueError):
            ClassSession("", 30, 40, PEOPLE)

    def test_csv_has_one_row_per_person_and_neutralises_formulas(self):
        c = ClassSession("Maths", 60, 30, PEOPLE, started=T0)
        for i in range(1, 41):
            c.tick(["a"], now=T0 + i)
        lines = to_csv([c.finish(now=T0 + 60)]).split("\n")
        self.assertIn("seconds_seen", lines[0])
        self.assertIn(",Asha,21,40.0,30.0,60.0,present,", lines[1])
        self.assertIn("'=cmd|x", lines[2])
        self.assertIn("absent", lines[2])


class TestConfirmer(unittest.TestCase):
    def test_needs_consecutive_sightings(self):
        c = Confirmer(3)
        self.assertEqual(c.update(["a"]), set())
        self.assertEqual(c.update(["a"]), set())
        self.assertEqual(c.update([]), set())            # streak broken
        self.assertEqual(c.update(["a"]), set())
        self.assertEqual(c.update(["a"]), set())
        self.assertEqual(c.update(["a"]), {"a"})


if __name__ == "__main__":
    unittest.main()
