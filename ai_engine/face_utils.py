"""Shared face code: low-light boost, one-photo augmentation, face detection (MediaPipe) and recognition (dlib).

The same FaceEngine is used by main.py (live attendance), enroll.py (build the database) and evaluate.py
(measure accuracy), so what you measure is exactly what you run.
"""
import time
from pathlib import Path

import cv2
import numpy as np

IMAGE_EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}

# --------------------------------------------------------------------------------------------------
# Low-light boost - identical idea to the drawing-board project:
#   light blur (very dark frames only, removes sensor noise that brightening would amplify)
#   -> gamma correction (brightness) -> CLAHE (local contrast)
# --------------------------------------------------------------------------------------------------
_CLAHE = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
DENOISE_BELOW = 70.0


def mean_brightness(frame_bgr):
    return float(cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2GRAY).mean())


def enhance(frame_bgr, target=110.0):
    mean = max(mean_brightness(frame_bgr), 1.0)
    if mean < DENOISE_BELOW:
        frame_bgr = cv2.GaussianBlur(frame_bgr, (5, 5), 0)
    gamma = 1.0 if mean >= target else float(np.clip(np.log(target / 255.0) / np.log(mean / 255.0), 0.3, 1.0))
    lut = (255.0 * (np.arange(256) / 255.0) ** gamma).astype(np.uint8)
    l, a, b = cv2.split(cv2.cvtColor(cv2.LUT(frame_bgr, lut), cv2.COLOR_BGR2LAB))
    return cv2.cvtColor(cv2.merge((_CLAHE.apply(l), a, b)), cv2.COLOR_LAB2BGR)


def auto_enhance(frame_bgr, mode="auto", threshold=90.0):
    """mode: 'auto' (only when the frame is dark), 'on' or 'off'. Returns (frame, was_enhanced)."""
    if mode == "off":
        return frame_bgr, False
    if mode == "on" or mean_brightness(frame_bgr) < threshold:
        return enhance(frame_bgr), True
    return frame_bgr, False


def box_overlap(a, b):
    """How much two (top, right, bottom, left) boxes overlap: 0 = not at all, 1 = identical."""
    t, r, bo, l = max(a[0], b[0]), min(a[1], b[1]), min(a[2], b[2]), max(a[3], b[3])
    inter = max(r - l, 0) * max(bo - t, 0)
    union = (a[1] - a[3]) * (a[2] - a[0]) + (b[1] - b[3]) * (b[2] - b[0]) - inter
    return inter / union if union > 0 else 0.0


class FaceTracker:
    """Remembers who a face is while it stays in the same place, so the slow description step is not repeated for
    every picture. A known face is looked at again every `recheck` pictures (an unknown one every `recheck_unknown`),
    so a mistake or a person swapping seats is corrected within a moment. New faces are always described at once."""

    def __init__(self, recheck=5, recheck_unknown=2, min_overlap=0.4):
        self.recheck, self.recheck_unknown, self.min_overlap = recheck, recheck_unknown, min_overlap
        self.tracks = []

    def resolve(self, boxes, describe):
        """boxes: face boxes in this picture. describe(list_of_boxes) -> [(id_or_None, distance)] for those boxes.
        Returns [(id_or_None, distance, looked_at_again?)] in the same order as `boxes`."""
        old, taken = self.tracks, set()
        out, new, todo = [None] * len(boxes), [None] * len(boxes), []
        for i, box in enumerate(boxes):
            best, best_o = None, self.min_overlap
            for j, t in enumerate(old):
                o = box_overlap(box, t["box"]) if j not in taken else 0.0
                if o >= best_o:
                    best, best_o = j, o
            if best is not None:
                taken.add(best)
                t = old[best]
                if t["age"] < (self.recheck if t["id"] is not None else self.recheck_unknown):
                    out[i] = (t["id"], t["dist"], False)
                    new[i] = {"box": box, "id": t["id"], "dist": t["dist"], "age": t["age"] + 1}
                    continue
            todo.append(i)
        if todo:
            for i, (pid, dist) in zip(todo, describe([boxes[i] for i in todo])):
                out[i] = (pid, dist, True)
                new[i] = {"box": boxes[i], "id": pid, "dist": dist, "age": 1}
        self.tracks = new
        return out


class FrameStacker:
    """Averages the last few frames of a live camera (a rolling window) to remove sensor grain.

    Grain is random and changes from frame to frame; the face stays the same. Averaging N frames cuts the grain by
    about sqrt(N) (4 frames -> half), so the brightening in `enhance` has much less noise to amplify. A person who
    moves fast is smeared a little, so use it for seated people and call `reset()` when the scene changes.
    """

    def __init__(self, n=4):
        self.n = max(int(n), 1)
        self.frames = []

    def reset(self):
        self.frames.clear()

    def add(self, frame_bgr):
        """Returns the average of the last `n` frames, including this one (uint8, same size)."""
        if self.frames and self.frames[-1].shape != frame_bgr.shape:
            self.frames.clear()
        self.frames.append(frame_bgr.astype(np.float32))
        if len(self.frames) > self.n:
            self.frames.pop(0)
        if len(self.frames) == 1:
            return frame_bgr
        return np.mean(self.frames, axis=0).astype(np.uint8)


def darken(frame_bgr, factor, noise_sigma=4.0, rng=None):
    """Simulate a dim room: scale brightness by `factor` and add sensor-like noise."""
    if factor >= 1.0:
        return frame_bgr.copy()
    rng = rng or np.random.default_rng(0)
    out = frame_bgr.astype(np.float32) * factor + rng.normal(0, noise_sigma, frame_bgr.shape)
    return np.clip(out, 0, 255).astype(np.uint8)


# --------------------------------------------------------------------------------------------------
# Augmentation: turn ONE photo into many realistic variants
# --------------------------------------------------------------------------------------------------
def _affine(img, angle=0.0, zoom=1.0, dx=0.0, dy=0.0):
    h, w = img.shape[:2]
    m = cv2.getRotationMatrix2D((w / 2, h / 2), angle, zoom)
    m[:, 2] += (dx * w, dy * h)
    return cv2.warpAffine(img, m, (w, h), borderMode=cv2.BORDER_REPLICATE)


def _op_brightness(img, rng):
    return np.clip(img.astype(np.float32) * rng.uniform(0.25, 1.4), 0, 255).astype(np.uint8)


def _op_gamma(img, rng):
    g = rng.uniform(0.6, 1.8)
    return cv2.LUT(img, (255.0 * (np.arange(256) / 255.0) ** g).astype(np.uint8))


def _op_contrast(img, rng):
    m = img.mean()
    return np.clip((img.astype(np.float32) - m) * rng.uniform(0.6, 1.4) + m, 0, 255).astype(np.uint8)


def _op_blur(img, rng):
    k = int(rng.choice([3, 5]))
    return cv2.GaussianBlur(img, (k, k), 0)


def _op_noise(img, rng):
    return np.clip(img.astype(np.float32) + rng.normal(0, rng.uniform(3, 10), img.shape), 0, 255).astype(np.uint8)


def _op_rotate(img, rng):
    return _affine(img, angle=float(rng.choice([-1, 1]) * rng.uniform(3, 15)))


def _op_zoom(img, rng):
    return _affine(img, zoom=float(rng.uniform(0.9, 1.15)))


def _op_shift(img, rng):
    return _affine(img, dx=float(rng.uniform(-0.05, 0.05)), dy=float(rng.uniform(-0.05, 0.05)))


def _op_flip(img, rng):
    return cv2.flip(img, 1)


AUGMENT_OPS = [_op_brightness, _op_gamma, _op_contrast, _op_blur, _op_noise, _op_rotate, _op_zoom, _op_shift, _op_flip]


def augment_variants(img_bgr, n, seed=0):
    """Return `n` new versions of one photo (each = 1-3 random changes: light, blur, noise, small tilt, zoom...).
    These only add variety in lighting/quality/small pose; they cannot invent a new head angle or expression."""
    rng = np.random.default_rng(seed)
    out = []
    for _ in range(n):
        ops = rng.choice(len(AUGMENT_OPS), size=int(rng.integers(1, 4)), replace=False)
        img = img_bgr
        for k in ops:
            img = AUGMENT_OPS[int(k)](img, rng)
        out.append(img)
    return out


# --------------------------------------------------------------------------------------------------
# Database helpers (encodings.npz = 128-d face encodings + the person name of each one)
# --------------------------------------------------------------------------------------------------
def save_database(path, encodings, names):
    np.savez(path, encodings=np.asarray(encodings, dtype=np.float64).reshape(-1, 128), names=np.array(names))


def load_database(path):
    """Returns (encodings (N,128), names list). Also reads the old encodings.pickle format."""
    path = Path(path)
    if path.suffix == ".pickle":
        import pickle
        with open(path, "rb") as f:
            data = pickle.load(f)
        enc = np.asarray(data["encodings"], dtype=np.float64).reshape(-1, 128)
        return enc, [data["labels"][i] for i in range(len(enc))]
    d = np.load(path, allow_pickle=False)
    return d["encodings"], [str(n) for n in d["names"]]


def best_match(known, names, enc):
    """Closest known encoding. Returns (name, distance); distance is inf if the database is empty."""
    if len(known) == 0:
        return "unknown", float("inf")
    dist = np.linalg.norm(known - enc, axis=1)
    i = int(dist.argmin())
    return names[i], float(dist[i])


# --------------------------------------------------------------------------------------------------
# Face engine
# --------------------------------------------------------------------------------------------------
class FaceEngine:
    def __init__(self, known=None, names=None, tolerance=0.55, static=False, max_faces=5,
                 det_conf=0.7, lowlight="auto"):
        import face_recognition
        import mediapipe as mp
        if not hasattr(mp, "solutions"):
            raise SystemExit("This project needs mediapipe==0.10.21 - run: pip install -r requirements.txt")
        self._fr = face_recognition
        self.mesh = mp.solutions.face_mesh.FaceMesh(static_image_mode=static, max_num_faces=max_faces,
                                                    min_detection_confidence=det_conf,
                                                    min_tracking_confidence=det_conf)
        self.known = np.zeros((0, 128)) if known is None else np.asarray(known)
        self.names = list(names or [])
        self.tolerance = tolerance
        self.lowlight = lowlight

    def locate(self, frame_bgr, pad=0.1):
        """Face boxes (top, right, bottom, left) from MediaPipe Face Mesh landmarks, padded a little so the
        forehead/chin are included."""
        h, w = frame_bgr.shape[:2]
        res = self.mesh.process(cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB))
        boxes = []
        for face in res.multi_face_landmarks or []:
            xs = np.array([lm.x for lm in face.landmark]) * w
            ys = np.array([lm.y for lm in face.landmark]) * h
            px, py = pad * (xs.max() - xs.min()), pad * (ys.max() - ys.min())
            boxes.append((int(max(ys.min() - py, 0)), int(min(xs.max() + px, w - 1)),
                          int(min(ys.max() + py, h - 1)), int(max(xs.min() - px, 0))))
        return boxes

    def encode(self, frame_bgr, boxes):
        """The 128 numbers that describe each face box (the slow step: about 90% of the time per picture)."""
        return self._fr.face_encodings(cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB), boxes) if boxes else []

    def detect_and_encode(self, frame_bgr, lowlight=None):
        """-> (boxes, 128-d encodings, boosted?) for every face found in the frame."""
        frame, boosted = auto_enhance(frame_bgr, lowlight or self.lowlight)
        boxes = self.locate(frame)
        if not boxes:
            return [], [], boosted
        return boxes, self.encode(frame, boxes), boosted

    def identify(self, frame_bgr, lowlight=None):
        """-> (list of (box, name, distance), boosted?)."""
        boxes, encs, boosted = self.detect_and_encode(frame_bgr, lowlight)
        out = []
        for box, enc in zip(boxes, encs):
            name, dist = best_match(self.known, self.names, enc)
            out.append((box, name if dist <= self.tolerance else "unknown", dist))
        return out, boosted


def largest_face(boxes, encs):
    """Index of the biggest face (the person standing in front of the camera), or None."""
    if not boxes:
        return None
    return int(np.argmax([(b - t) * (r - l) for t, r, b, l in boxes]))


def build_database(enroll_dir, engine, augment=0, seed=0, lowlight="auto"):
    """Read data/enroll/<Name>/*.jpg and compute encodings. With augment=N every photo also gets N augmented
    copies. Returns (encodings, names, stats) where stats = {name: (photos, variants_tried, variants_used)}."""
    encodings, names, stats = [], [], {}
    for person in sorted(p for p in Path(enroll_dir).iterdir() if p.is_dir() and not p.name.startswith("_")):
        photos = sorted(f for f in person.iterdir() if f.suffix.lower() in IMAGE_EXT)
        tried = used = 0
        for pi, photo in enumerate(photos):
            img = cv2.imread(str(photo))
            if img is None:
                continue
            for variant in [img] + augment_variants(img, augment, seed + pi):
                tried += 1
                boxes, encs, _ = engine.detect_and_encode(variant, lowlight)
                k = largest_face(boxes, encs)
                if k is None:
                    continue
                encodings.append(encs[k])
                names.append(person.name)
                used += 1
        stats[person.name] = (len(photos), tried, used)
    return np.array(encodings).reshape(-1, 128), names, stats
