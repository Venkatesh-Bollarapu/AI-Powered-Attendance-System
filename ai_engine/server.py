"""HTTP API for the attendance engine, so a website can use it.   Run:  python server.py   then open http://localhost:8000

The website only shows the camera and the results. ALL the recognition runs here, in Python, with the same code as
main.py: MediaPipe Face Mesh finds faces, dlib (face_recognition) makes the 128-number description, OpenCV does the
low-light boost, frame stacking and the one-photo augmentation. Results can also be saved to the Node + MongoDB backend.
"""
import argparse
import base64
import hmac
import json
import os
import threading
import time
import uuid
from datetime import datetime
from pathlib import Path

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles

import face_utils as fu
from session import ClassSession, Confirmer, to_csv

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ.get("ATTENDANCE_DATA", ROOT / "server_data"))
WEB_DIST = ROOT.parent / "web" / "dist"
DB_URL = os.environ.get("ATTENDANCE_API_URL", "http://127.0.0.1:5000/attendance")   # the Node + MongoDB backend; "" = off
ACCESS_KEY = os.environ.get("ATTENDANCE_KEY", "")   # optional access code; when set, every /api call except /api/health needs it
MAX_SIDE = 1280
LOCK = threading.RLock()                         # the face models are not thread safe
READY = threading.Event()                        # set once the face engines are loaded and warmed up


def warm_up():
    """Load the face engines right at start-up, so the first camera pictures are not slow (on a small free server
    the first load takes a while)."""
    try:
        with LOCK:
            blank = np.zeros((240, 320, 3), np.uint8)
            for kind in ("live", "still"):
                engine(kind).locate(blank)
    except Exception as exc:  # noqa: BLE001 - never stop the server because of the warm-up
        print("warm-up failed:", exc)
    finally:
        READY.set()


def today():
    return datetime.now().strftime("%Y-%m-%d")


def b64jpg(img, size=None, q=80):
    if size:
        img = cv2.resize(img, (size, size), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, q])
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode()


def decode(data):
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(400, "That file could not be read as an image.")
    h, w = img.shape[:2]
    if max(h, w) > MAX_SIDE:
        s = MAX_SIDE / max(h, w)
        img = cv2.resize(img, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA)
    return img


# ---------------------------------------------------------------------------------------------------- storage
class Store:
    """people.json (name, roll, thumbnail) + encodings.npz (128 numbers per sample; `names` holds the person id)."""

    def __init__(self, folder):
        self.dir = Path(folder)
        self.dir.mkdir(parents=True, exist_ok=True)
        self.people, self.enc, self.ids, self.original = [], np.zeros((0, 128)), [], np.zeros(0, bool)
        pj, ne = self.dir / "people.json", self.dir / "encodings.npz"
        if pj.exists() and ne.exists():
            self.people = json.loads(pj.read_text())
            d = np.load(ne, allow_pickle=False)
            self.enc, self.ids, self.original = d["encodings"], [str(x) for x in d["names"]], d["original"]

    def save(self):
        (self.dir / "people.json").write_text(json.dumps(self.people))
        np.savez(self.dir / "encodings.npz", encodings=self.enc, names=np.array(self.ids), original=self.original)

    def add(self, person, encs, original_flags):
        self.people.append(person)
        self.enc = np.vstack([self.enc, np.asarray(encs).reshape(-1, 128)])
        self.ids += [person["id"]] * len(encs)
        self.original = np.concatenate([self.original, np.asarray(original_flags, bool)])
        self.save()

    def remove(self, pid):
        keep = np.array([i != pid for i in self.ids], bool) if self.ids else np.zeros(0, bool)
        self.people = [p for p in self.people if p["id"] != pid]
        self.enc, self.original = self.enc[keep], self.original[keep]
        self.ids = [i for i in self.ids if i != pid]
        self.save()

    def sessions_file(self, day=None):
        return self.dir / f"sessions-{day or today()}.json"

    def sessions(self, day=None):
        f = self.sessions_file(day)
        return json.loads(f.read_text()) if f.exists() else []

    def add_session(self, rec):
        f = self.sessions_file(rec["date"])
        f.write_text(json.dumps(self.sessions(rec["date"]) + [rec]))

    def clear_sessions(self):
        self.sessions_file().unlink(missing_ok=True)


store = Store(DATA)
_engines = {}


def engine(kind):
    """'live' tracks faces from a video stream; 'still' is for single photos (enrolment, the lab)."""
    if kind not in _engines:
        _engines[kind] = fu.FaceEngine(static=(kind == "still"), max_faces=5, det_conf=0.5, lowlight="auto")
    return _engines[kind]


def match(enc, tolerance, only_original=False):
    ids, mask = store.ids, None
    if only_original:
        mask = store.original
    if len(store.enc) == 0 or (mask is not None and not mask.any()):
        return None, float("inf")
    enc_set = store.enc if mask is None else store.enc[mask]
    id_set = ids if mask is None else [i for i, m in zip(ids, mask) if m]
    name, dist = fu.best_match(enc_set, id_set, enc)
    return (name if dist <= tolerance else None), dist


def person_by_id(pid):
    return next((p for p in store.people if p["id"] == pid), None)


# ---------------------------------------------------------------------------------------------------- app
app = FastAPI(title="Rollcall attendance API (Python)")


@app.middleware("http")
async def access_code(request, call_next):
    """If ATTENDANCE_KEY is set (do this when the server is on the internet), faces and names are only
    shown to people who know the code. Added before CORS so that even the 401 answer reaches the website."""
    if ACCESS_KEY and request.method != "OPTIONS" and request.url.path.startswith("/api/") and request.url.path != "/api/health":
        if not hmac.compare_digest(request.headers.get("x-access-key", "").encode(), ACCESS_KEY.encode()):
            return JSONResponse({"detail": "This server needs the access code."}, status_code=401)
    return await call_next(request)


app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.middleware("http")
async def private_network(request, call_next):
    """Lets a website opened from the internet (e.g. GitHub Pages) talk to this server on your own computer."""
    resp = await call_next(request)
    resp.headers["Access-Control-Allow-Private-Network"] = "true"
    return resp


@app.get("/api/health")
def health():
    return {"ok": True, "engine": "python", "opencv": cv2.__version__, "people": len(store.people), "database": bool(DB_URL), "locked": bool(ACCESS_KEY), "ready": READY.is_set()}


@app.on_event("startup")
def start_warm_up():
    threading.Thread(target=warm_up, daemon=True).start()


@app.get("/api/auth")
def auth():
    """Answers 200 only if the access code (if any) is right; the website uses it to check the code."""
    return {"ok": True}


@app.get("/api/people")
def list_people():
    counts = {p["id"]: store.ids.count(p["id"]) for p in store.people}
    return [{**p, "samples": counts.get(p["id"], 0)} for p in store.people]


@app.post("/api/people")
def add_person(name: str = Form(...), roll: str = Form(""), consent: bool = Form(False), augment: int = Form(12), photo: UploadFile = File(...)):
    if not name.strip():
        raise HTTPException(400, "Enter the person's name.")
    if not consent:
        raise HTTPException(400, "Confirm that the person agreed to be enrolled.")
    augment = max(0, min(int(augment), 30))
    img = decode(photo.file.read())
    with LOCK:
        eng = engine("still")
        boxes, encs, _ = eng.detect_and_encode(img, "off")
        k = fu.largest_face(boxes, encs)
        if k is None:
            raise HTTPException(400, "No face was found. Use a sharp, front-facing photo with the whole face visible and good light.")
        encodings, flags, tiles = [encs[k]], [True], []
        top, right, bottom, left = boxes[k]
        size = max(bottom - top, right - left) * 1.7
        cx, cy = (left + right) / 2, (top + bottom) / 2
        x0, y0 = int(max(cx - size / 2, 0)), int(max(cy - size / 2, 0))
        crop = img[y0:int(cy + size / 2), x0:int(cx + size / 2)]
        for i, v in enumerate(fu.augment_variants(img, augment, seed=int(time.time()) % 100000)):
            vb, ve, _ = eng.detect_and_encode(v, "auto")
            j = fu.largest_face(vb, ve)
            ok = j is not None
            if ok:
                encodings.append(ve[j]); flags.append(False)
            tiles.append({"label": f"Variation {i + 1}", "ok": ok, "image": b64jpg(v, 96, 70)})
        person = {"id": "p_" + uuid.uuid4().hex[:10], "name": name.strip()[:60], "roll": roll.strip()[:30], "thumb": b64jpg(crop, 96) if crop.size else ""}
        store.add(person, encodings, flags)
    used = sum(t["ok"] for t in tiles)
    return {"person": {**person, "samples": len(encodings)}, "used": used, "total": augment, "tiles": tiles, "several_faces": len(boxes) > 1}


@app.delete("/api/people/{pid}")
def delete_person(pid: str):
    if not person_by_id(pid):
        raise HTTPException(404, "No such person.")
    with LOCK:
        store.remove(pid)
    return {"ok": True}


# ---------------------------------------------------------------------------------------------------- live recognition
CLIENTS = {}          # per browser tab: frame stacker + confirmer
SESSION = {"s": None}


def client_state(cid):
    now = time.time()
    for k in [k for k, v in CLIENTS.items() if now - v["seen"] > 300]:
        del CLIENTS[k]
    st = CLIENTS.setdefault(cid, {"stack": fu.FrameStacker(4), "conf": Confirmer(2), "tracker": fu.FaceTracker(), "seen": now})
    st["seen"] = now
    return st


def finish_session(early):
    s = SESSION["s"]
    if s is None:
        return None
    SESSION["s"] = None
    rec = s.finish(early=early)
    rec["db"] = "off"
    store.add_session(rec)
    if DB_URL:
        threading.Thread(target=_send_to_db, args=(rec,), daemon=True).start()
    return rec


def _send_to_db(rec):
    """Best effort: the same records main.py sends to the Node + MongoDB backend."""
    import requests
    iso = datetime.fromtimestamp(rec["started"]).isoformat(timespec="seconds")
    body = [{"session": iso, "name": r["name"], "attended_time": r["seconds"], "status": r["status"].capitalize()} for r in rec["rows"]]
    try:
        ok = requests.post(DB_URL, json=body, timeout=4).ok
    except requests.RequestException:
        ok = False
    f = store.sessions_file(rec["date"])
    data = store.sessions(rec["date"])
    for d in data:
        if d["id"] == rec["id"]:
            d["db"] = "saved" if ok else "unreachable"
    f.write_text(json.dumps(data))


def session_view():
    s = SESSION["s"]
    if s is not None and s.is_over():
        finish_session(False)
        s = None
    return {"running": s is not None, **(s.snapshot() if s else {})}


@app.post("/api/recognize")
def recognize(image: UploadFile = File(...), lowlight: str = Form("auto"), tolerance: float = Form(0.55), stack: int = Form(4), client: str = Form("default")):
    img = decode(image.file.read())
    t0 = time.time()
    brightness = fu.mean_brightness(img)
    with LOCK:
        st = client_state(client)
        st["stack"].n = max(1, min(int(stack), 8))
        averaged = st["stack"].add(img) if st["stack"].n > 1 else img
        dark = lowlight == "on" or (lowlight == "auto" and brightness < 90.0)
        src = averaged if dark and st["stack"].n > 1 else img
        eng = engine("live")
        frame, boosted = fu.auto_enhance(src, lowlight)
        boxes = eng.locate(frame)

        def describe(sub):                       # the slow step, only for faces that need it
            return [match(enc, tolerance) for enc in eng.encode(frame, sub)]
        who = st["tracker"].resolve(boxes, describe)
        faces, recognised = [], []
        for (top, right, bottom, left), (pid, dist, _) in zip(boxes, who):
            p = person_by_id(pid) if pid else None
            faces.append({"box": {"x": left, "y": top, "w": right - left, "h": bottom - top}, "id": pid, "name": p["name"] if p else None, "distance": round(dist, 3) if dist != float("inf") else None})
            if p:
                recognised.append(pid)
        confirmed = st["conf"].update(recognised)
        s = SESSION["s"]
        if s is not None:
            s.tick(confirmed)
    return {"faces": faces, "width": img.shape[1], "height": img.shape[0], "brightness": round(brightness, 1), "boosted": boosted,
            "stacked": bool(dark and st["stack"].n > 1 and len(st["stack"].frames) > 1), "ms": round((time.time() - t0) * 1000), "session": session_view()}


# ---------------------------------------------------------------------------------------------------- classes
@app.post("/api/session/start")
def start_session(label: str = Form(""), duration: float = Form(...), min_seen: float = Form(...)):
    with LOCK:
        if SESSION["s"] is not None and not SESSION["s"].is_over():
            raise HTTPException(409, "A class is already running.")
        if not store.people:
            raise HTTPException(400, "Add people first.")
        try:
            SESSION["s"] = ClassSession(label, duration, min_seen, store.people)
        except ValueError as e:
            raise HTTPException(400, str(e))
        for st in CLIENTS.values():
            st["conf"] = Confirmer(2)
    return session_view()


@app.get("/api/session")
def get_session():
    with LOCK:
        return session_view()


@app.post("/api/session/stop")
def stop_session():
    with LOCK:
        rec = finish_session(True)
    return {"finished": rec}


@app.get("/api/sessions")
def list_sessions():
    return store.sessions()


@app.delete("/api/sessions")
def clear_sessions():
    with LOCK:
        if SESSION["s"] is not None:
            raise HTTPException(409, "A class is running.")
        store.clear_sessions()
    return {"ok": True}


@app.get("/api/sessions.csv")
def sessions_csv():
    return PlainTextResponse(to_csv(store.sessions()), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="attendance-{today()}.csv"'})


# ---------------------------------------------------------------------------------------------------- dim-light lab
LAB_VARIANTS = [{"id": "none", "label": "No boost"}, {"id": "boost", "label": "Boost"}, {"id": "stack", "label": "Stacked boost"}]
LAB_LEVELS = [1.0, 0.3, 0.15, 0.08]


@app.post("/api/lab")
def lab(person_id: str = Form(...), frames: list[UploadFile] = File(...), tolerance: float = Form(0.55), noise: float = Form(4.0), levels: str = Form("")):
    if not person_by_id(person_id):
        raise HTTPException(404, "Choose an enrolled person.")
    lv = [float(x) for x in levels.split(",") if x.strip()] or LAB_LEVELS
    imgs = [decode(f.file.read()) for f in frames][:40]
    with LOCK:
        eng = engine("still")
        usable = [im for im in imgs if eng.detect_and_encode(im, "off")[0]]
        rows = []
        for level in lv:
            n = len(usable)
            cell = {v["id"]: {"found": 0, "correct": 0, "wrong": 0, "singleCorrect": 0} for v in LAB_VARIANTS}
            bright = 0.0
            for i, im in enumerate(usable):
                rng = np.random.default_rng(i + 1)
                dark = fu.darken(im, level, 4.0 if noise is None else noise, rng)
                bright += fu.mean_brightness(dark)
                group = [dark] + [fu.darken(usable[(i + j) % n], level, noise, np.random.default_rng(i * 31 + j + 1000)) for j in range(1, 4)]
                stacked = np.mean([g.astype(np.float32) for g in group], axis=0).astype(np.uint8)
                for vid, frame, mode in (("none", dark, "off"), ("boost", dark, "on"), ("stack", stacked, "on")):
                    boxes, encs, _ = eng.detect_and_encode(frame, mode)
                    k = fu.largest_face(boxes, encs)
                    c = cell[vid]
                    if k is None:
                        continue
                    c["found"] += 1
                    who, _ = match(encs[k], tolerance)
                    c["correct"] += who == person_id
                    c["wrong"] += who is not None and who != person_id
                    who1, _ = match(encs[k], tolerance, only_original=True)
                    c["singleCorrect"] += who1 == person_id
            rows.append({"level": level, "n": n, "brightness": bright / n if n else 0,
                         "rates": {vid: {k: (v / n if n else 0) for k, v in c.items()} for vid, c in cell.items()}})
    return {"rows": rows, "variants": LAB_VARIANTS, "framesCaptured": len(imgs), "framesUsable": len(usable)}


# the built website (if present) is served from the same address, so one command starts everything
if WEB_DIST.exists():
    app.mount("/", StaticFiles(directory=WEB_DIST, html=True), name="web")


def main():
    global DB_URL
    ap = argparse.ArgumentParser(description="Attendance engine as a web API")
    ap.add_argument("--host", default="127.0.0.1", help="use 0.0.0.0 to let other computers on your network connect")
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--api-url", default=DB_URL, help="Node + MongoDB backend that finished classes are sent to")
    ap.add_argument("--no-api", action="store_true", help="do not send finished classes to the backend")
    args = ap.parse_args()
    DB_URL = "" if args.no_api else args.api_url
    import uvicorn
    print(f"Rollcall server: http://{args.host}:{args.port}   data folder: {DATA}")
    uvicorn.run(app, host=args.host, port=args.port, log_level="warning")


if __name__ == "__main__":
    main()
