"""Real-time attendance: detect and recognise faces from a webcam (or video file), add up how long each person
was in view, and mark Present / Absent at the end of the time window.

Run:  python main.py                         (webcam, 30 s window, Present if seen for more than 20 s)
      python main.py --source class.mp4 --no-api --no-display
Keys: q = stop early and show the summary
"""
import argparse
import csv
import time
from datetime import datetime
from pathlib import Path

import cv2
import numpy as np

import face_utils as fu

ROOT = Path(__file__).resolve().parent


def parse_args():
    p = argparse.ArgumentParser(description="Face-recognition attendance tracker")
    p.add_argument("--db", default=str(ROOT / "encodings.npz"), help="database made by enroll.py")
    p.add_argument("--source", default="0", help="camera index (0) or a video file")
    p.add_argument("--duration", type=float, default=30.0, help="attendance window in seconds")
    p.add_argument("--present-threshold", type=float, default=20.0, help="seconds seen to count as Present")
    p.add_argument("--tolerance", type=float, default=0.55, help="max face distance for a match (lower = stricter)")
    p.add_argument("--lowlight", choices=["auto", "on", "off"], default="auto")
    p.add_argument("--stack", type=int, default=4, help="in the dark, average the last N frames to remove grain before brightening (1 = off)")
    p.add_argument("--camera-brightness", type=float, default=None, help="ask the camera for a brighter picture (its own brightness setting; many cameras ignore this)")
    p.add_argument("--det-conf", type=float, default=0.7)
    p.add_argument("--process-every", type=int, default=1, help="run recognition on every Nth frame (speed)")
    p.add_argument("--api-url", default="http://127.0.0.1:5000/attendance")
    p.add_argument("--no-api", action="store_true", help="do not send results to the backend")
    p.add_argument("--no-display", action="store_true", help="run without windows (for videos / servers)")
    p.add_argument("--log", default=str(ROOT / "attendance_log.csv"), help="local CSV log (always written)")
    return p.parse_args()


def summary_image(shape, lines):
    img = np.zeros(shape, dtype=np.uint8)
    cv2.putText(img, "ATTENDANCE SUMMARY", (shape[1] // 2 - 220, 80), cv2.FONT_HERSHEY_SIMPLEX, 1.1, (0, 255, 255), 3)
    y = shape[0] // 2 - len(lines) * 20
    for line in lines:
        (tw, _), _ = cv2.getTextSize(line, cv2.FONT_HERSHEY_SIMPLEX, 0.8, 2)
        cv2.putText(img, line, ((shape[1] - tw) // 2, y), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 255, 0), 2)
        y += 40
    return img


def send_to_backend(url, records):
    import requests
    try:
        resp = requests.post(url, json=records, timeout=5)
        if resp.ok:
            print("saved to the database via", url)
        else:
            print(f"backend rejected the data: HTTP {resp.status_code} {resp.text[:200]}")
    except requests.RequestException as exc:
        print("could not reach the backend (results are still in the local CSV):", exc)


def main():
    args = parse_args()
    known, names = fu.load_database(args.db)
    if len(names) == 0:
        raise SystemExit("The database is empty. Run enroll.py first.")
    people = sorted(set(names))
    engine = fu.FaceEngine(known, names, args.tolerance, static=False, det_conf=args.det_conf, lowlight=args.lowlight)

    is_file = not args.source.isdigit()
    cap = cv2.VideoCapture(args.source if is_file else int(args.source))
    if not cap.isOpened():
        raise SystemExit(f"Could not open the video source: {args.source}")
    if not is_file:
        cap.set(3, 640)
        cap.set(4, 480)
        if args.camera_brightness is not None:
            cap.set(cv2.CAP_PROP_AUTO_EXPOSURE, 3)       # let the camera lengthen its exposure in the dark
            accepted = cap.set(cv2.CAP_PROP_BRIGHTNESS, args.camera_brightness)
            print("camera brightness set" if accepted else "this camera does not allow changing its brightness; continuing without")

    def clock():  # video files use the video's own timeline so results do not depend on processing speed
        return cap.get(cv2.CAP_PROP_POS_MSEC) / 1000.0 if is_file else time.time()

    stacker = fu.FrameStacker(args.stack)
    dwell = {p: 0.0 for p in people}
    start = last = clock()
    shown, frame_i, fps = [], 0, 0.0
    boosted, last_wall, shape = False, time.time(), (480, 640, 3)

    while True:
        ok, frame = cap.read()
        if not ok:
            break
        shape = frame.shape
        now = clock()
        dt, last = max(now - last, 0.0), now

        # keep the rolling window up to date; only use the averaged picture when the room is dark
        averaged = stacker.add(frame) if args.stack > 1 else frame
        if frame_i % max(args.process_every, 1) == 0:
            dark = fu.mean_brightness(frame) < 90.0
            shown, boosted = engine.identify(averaged if dark else frame)
        frame_i += 1

        for person in {name for _, name, _ in shown if name != "unknown"}:
            dwell[person] += dt

        wall = time.time()
        fps = 0.9 * fps + 0.1 / max(wall - last_wall, 1e-6)
        last_wall = wall

        if not args.no_display:
            overlay = frame.copy()
            cv2.rectangle(overlay, (0, 0), (frame.shape[1], 50), (0, 0, 0), -1)
            frame = cv2.addWeighted(overlay, 0.6, frame, 0.4, 0)
            title = f"ATTENDANCE  {min(now - start, args.duration):.0f}/{args.duration:.0f}s  {fps:.0f} FPS"
            cv2.putText(frame, title + ("  LOW-LIGHT BOOST" if boosted else ""), (10, 35),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 255, 0), 2)
            for (top, right, bottom, left), name, _ in shown:
                color = (0, 0, 255) if name == "unknown" else (0, 255, 0)
                label = "Unknown" if name == "unknown" else f"{name}  {dwell[name]:.1f}s"
                cv2.rectangle(frame, (left, top), (right, bottom), color, 2)
                cv2.putText(frame, label, (left, max(top - 8, 60)), cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2)
            cv2.imshow("attendance", frame)
            if cv2.waitKey(1) & 0xFF == ord("q"):
                break
        if now - start >= args.duration:
            break

    cap.release()

    session = datetime.now().isoformat(timespec="seconds")
    records, lines = [], []
    for person in people:
        status = "Present" if dwell[person] > args.present_threshold else "Absent"
        records.append({"session": session, "name": person, "attended_time": round(dwell[person], 2), "status": status})
        lines.append(f"{person}   {dwell[person]:.2f} sec   {status}")

    new_log = not Path(args.log).exists()
    with open(args.log, "a", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["session", "name", "attended_time", "status"])
        if new_log:
            w.writeheader()
        w.writerows(records)
    if not args.no_api:
        send_to_backend(args.api_url, records)

    print("\n".join(lines))
    if not args.no_display:
        cv2.imshow("attendance", summary_image(shape, lines))
        cv2.waitKey(0)
        cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
