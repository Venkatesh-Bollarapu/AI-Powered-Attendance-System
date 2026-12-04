"""Timed attendance for the web server: a class runs for a fixed length, the time each person is seen is added up,
and at the end anyone seen for at least the minimum time is Present, everyone else Absent.
(Same rule as main.py: 'Present if seen for more than N seconds of the window'.) No camera or models needed here."""
import time
from datetime import datetime

MAX_GAP = 5.0   # longest gap credited between two camera checks (a stalled client must not hand out free minutes)


def clock(ts):
    return datetime.fromtimestamp(ts).strftime("%H:%M:%S")


class Confirmer:
    """A person only counts after being recognised in `need` consecutive checks (one lucky frame is not enough)."""

    def __init__(self, need=2):
        self.need, self.counts = need, {}

    def update(self, ids):
        """ids = everyone recognised in this frame. Returns the set that is confirmed now."""
        ids = set(ids)
        self.counts = {i: self.counts.get(i, 0) + 1 for i in ids}
        return {i for i, n in self.counts.items() if n >= self.need}


class ClassSession:
    def __init__(self, label, duration, min_seen, people, started=None):
        if not duration > 0:
            raise ValueError("The class length must be more than zero.")
        if not (0 < min_seen <= duration):
            raise ValueError("The time needed to be present must be more than zero and no longer than the class.")
        self.label = (label or "").strip()
        self.duration, self.min_seen = float(duration), float(min_seen)
        self.started = time.time() if started is None else started
        self.last = self.started
        self.people = [{"id": p["id"], "name": p["name"], "roll": p.get("roll", "")} for p in people]
        self.seen = {p["id"]: {"seconds": 0.0, "first": None} for p in self.people}

    def elapsed(self, now=None):
        now = time.time() if now is None else now
        return min(self.duration, max(0.0, now - self.started))

    def is_over(self, now=None):
        return self.elapsed(now) >= self.duration

    def tick(self, ids, now=None):
        """Credit the time since the last check to everyone confirmed in this frame."""
        now = time.time() if now is None else now
        dt = min(max(0.0, now - self.last), MAX_GAP)
        self.last = now
        for i in ids:
            e = self.seen.get(i)
            if e is None:
                continue
            e["seconds"] = min(e["seconds"] + dt, self.duration)
            if e["first"] is None:
                e["first"] = now

    def snapshot(self, now=None):
        el = self.elapsed(now)
        return {
            "label": self.label, "elapsed": el, "remaining": self.duration - el, "duration": self.duration,
            "min_seen": self.min_seen, "over": self.is_over(now),
            "rows": [{**p, "seconds": self.seen[p["id"]]["seconds"], "counted": self.seen[p["id"]]["seconds"] >= self.min_seen,
                      "pct": min(1.0, self.seen[p["id"]]["seconds"] / self.min_seen)} for p in self.people],
        }

    def finish(self, now=None, early=False):
        now = time.time() if now is None else now
        ended = min(now, self.started + self.duration)
        rows = []
        for p in self.people:
            e = self.seen[p["id"]]
            rows.append({**p, "seconds": round(e["seconds"], 1), "status": "present" if e["seconds"] >= self.min_seen else "absent",
                         "first_seen": "" if e["first"] is None else clock(e["first"])})
        return {"id": f"{int(self.started * 1000):x}", "label": self.label, "date": datetime.fromtimestamp(self.started).strftime("%Y-%m-%d"),
                "started": self.started, "ended": ended, "duration": self.duration, "min_seen": self.min_seen, "early": early, "rows": rows}


def _cell(v):
    s = str(v if v is not None else "")
    if s[:1] in ("=", "+", "-", "@"):
        s = "'" + s                      # stop spreadsheet formulas in names
    return '"' + s.replace('"', '""') + '"' if any(c in s for c in ',"\n') else s


def to_csv(sessions):
    """One row per person per class."""
    rows = ["date,class,start,end,name,roll,seconds_seen,seconds_needed,class_seconds,status,first_seen"]
    for s in sessions:
        for r in s["rows"]:
            rows.append(",".join(_cell(v) for v in [s["date"], s["label"] or "Class", clock(s["started"]), clock(s["ended"]), r["name"], r["roll"],
                                                    r["seconds"], s["min_seen"], s["duration"], r["status"], r["first_seen"]]))
    return "\n".join(rows)
