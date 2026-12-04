"""Measure how well the attendance system recognises people - including in dim light - and whether one-photo
augmentation helps.

Folder layout (put your own photos here; data/ is git-ignored because faces are personal data - get consent!):
  data/enroll/<Name>/photo.jpg      the photo(s) used to register each person (e.g. 1 photo each)
  data/test/<Name>/*.jpg            OTHER photos of the same people (different day / angle / light), 5-20 each
  data/test/_unknown/*.jpg          photos of people who are NOT enrolled (to measure false accepts)

Run:  python evaluate.py
Output: results/eval_recognition.md and results/eval_recognition.csv, printed as tables.

For every darkness level it compares: boost off vs boost on  x  enrolled without vs with augmentation.
It also sweeps the match threshold (--tolerance in main.py) so you can pick a sensible value with numbers.
"""
import argparse
import csv
from pathlib import Path

import cv2
import numpy as np

import face_utils as fu

ROOT = Path(__file__).resolve().parent


def list_probes(test_dir):
    probes = []
    for folder in sorted(p for p in Path(test_dir).iterdir() if p.is_dir()):
        truth = None if folder.name == "_unknown" else folder.name
        for f in sorted(folder.iterdir()):
            if f.suffix.lower() in fu.IMAGE_EXT:
                probes.append((truth, f))
    return probes


def score(probes, known, names, tol):
    """probes: list of (true name or None for a stranger, encoding or None if no face found)."""
    ok = wrong = rejected = noface = known_n = unk_n = false_accept = 0
    for truth, enc in probes:
        if truth is None:                       # stranger: a good system says 'unknown'
            if enc is None:
                continue
            unk_n += 1
            _, dist = fu.best_match(known, names, enc)
            false_accept += dist <= tol
            continue
        known_n += 1
        if enc is None:
            noface += 1
            continue
        name, dist = fu.best_match(known, names, enc)
        if dist > tol:
            rejected += 1
        elif name == truth:
            ok += 1
        else:
            wrong += 1
    pct = lambda a, b: round(100.0 * a / b, 1) if b else None  # noqa: E731
    return {"known_probes": known_n, "correct_%": pct(ok, known_n), "wrong_person_%": pct(wrong, known_n),
            "not_recognised_%": pct(rejected + noface, known_n), "no_face_found_%": pct(noface, known_n),
            "stranger_probes": unk_n, "false_accept_%": pct(false_accept, unk_n)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--enroll", default=str(ROOT / "data" / "enroll"))
    ap.add_argument("--test", default=str(ROOT / "data" / "test"))
    ap.add_argument("--augment", type=int, default=12)
    ap.add_argument("--levels", type=float, nargs="+", default=[1.0, 0.5, 0.3, 0.15],
                    help="brightness multipliers to simulate dim light (1.0 = original photo)")
    ap.add_argument("--tolerance", type=float, default=0.55)
    ap.add_argument("--det-conf", type=float, default=0.7)
    ap.add_argument("--noise", type=float, default=4.0)
    args = ap.parse_args()

    for d in (args.enroll, args.test):
        if not Path(d).is_dir():
            raise SystemExit(f"Folder not found: {d}  (see the layout at the top of evaluate.py)")
    engine = fu.FaceEngine(static=True, det_conf=args.det_conf)

    print("building databases ...")
    databases = {}
    for label, n in (("no augmentation", 0), (f"augmented x{args.augment}", args.augment)):
        enc, names, stats = fu.build_database(args.enroll, engine, n)
        databases[label] = (enc, names)
        print(f"  {label}: {len(names)} encodings for {len(stats)} people")

    probes = list_probes(args.test)
    if not probes:
        raise SystemExit("No test photos found.")
    images = {f: cv2.imread(str(f)) for _, f in probes}
    rng = np.random.default_rng(0)

    rows = []
    clean_probes = None
    for level in args.levels:
        for boost in ("off", "auto"):
            encoded = []
            for truth, f in probes:
                dark = fu.darken(images[f], level, args.noise, rng)
                boxes, encs, _ = engine.detect_and_encode(dark, lowlight=boost)
                k = fu.largest_face(boxes, encs)
                encoded.append((truth, None if k is None else encs[k]))
            if level == args.levels[0] and boost == "auto":
                clean_probes = encoded
            for label, (known, names) in databases.items():
                row = {"brightness": level, "low_light_boost": "on" if boost == "auto" else "off",
                       "enrolment": label, **score(encoded, known, names, args.tolerance)}
                rows.append(row)
                print(row)

    # threshold sweep on the first (brightest) level with the boost on
    sweep = []
    for label, (known, names) in databases.items():
        for tol in (0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70):
            s = score(clean_probes, known, names, tol)
            sweep.append({"enrolment": label, "tolerance": tol, "correct_%": s["correct_%"],
                          "wrong_person_%": s["wrong_person_%"], "not_recognised_%": s["not_recognised_%"],
                          "false_accept_%": s["false_accept_%"]})

    out = ROOT / "results"
    out.mkdir(exist_ok=True)
    with open(out / "eval_recognition.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)

    def md(table):
        cols = list(table[0].keys())
        lines = ["| " + " | ".join(cols) + " |", "|" + "---|" * len(cols)]
        lines += ["| " + " | ".join("-" if r[c] is None else str(r[c]) for c in cols) + " |" for r in table]
        return "\n".join(lines)

    text = (f"## Recognition accuracy ({len(probes)} test photos, tolerance {args.tolerance})\n\n{md(rows)}\n\n"
            f"## Threshold sweep (brightness {args.levels[0]}, low-light boost on)\n\n{md(sweep)}\n")
    (out / "eval_recognition.md").write_text(text)
    print("\n" + text)
    print("saved results/eval_recognition.[md|csv]")


if __name__ == "__main__":
    main()
