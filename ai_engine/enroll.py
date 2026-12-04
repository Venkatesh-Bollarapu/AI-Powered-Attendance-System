"""Build the face database from photos.

Folder layout:   data/enroll/<PersonName>/photo1.jpg   (one clear, front-facing photo per person is enough)
Run:             python enroll.py                    (adds 12 augmented copies per photo by default)
                 python enroll.py --augment 0        (no augmentation, for comparison)
Output:          encodings.npz

Why augment? With only one photo, the system has seen the person in one lighting and one pose. Augmentation makes
extra versions (darker/brighter, blurred, noisy, slightly tilted or zoomed) so the person is still recognised in
those conditions. It does NOT create new head angles or expressions - add 2-3 real photos if you can.
Run evaluate.py to measure whether augmentation actually helps on your data.
"""
import argparse
from pathlib import Path

import face_utils as fu

ROOT = Path(__file__).resolve().parent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--enroll-dir", default=str(ROOT / "data" / "enroll"))
    ap.add_argument("--out", default=str(ROOT / "encodings.npz"))
    ap.add_argument("--augment", type=int, default=12, help="augmented copies per photo (0 = none)")
    ap.add_argument("--lowlight", choices=["auto", "on", "off"], default="auto")
    ap.add_argument("--det-conf", type=float, default=0.7)
    ap.add_argument("--seed", type=int, default=0)
    args = ap.parse_args()

    if not Path(args.enroll_dir).is_dir():
        raise SystemExit(f"Folder not found: {args.enroll_dir}\nCreate it like: data/enroll/Venkatesh/photo.jpg")
    engine = fu.FaceEngine(static=True, det_conf=args.det_conf, lowlight=args.lowlight)
    encodings, names, stats = fu.build_database(args.enroll_dir, engine, args.augment, args.seed, args.lowlight)
    if len(names) == 0:
        raise SystemExit("No faces were found in any photo. Use clear, well-lit, front-facing photos.")
    fu.save_database(args.out, encodings, names)

    print(f"{'person':<20}{'photos':>8}{'tried':>8}{'used':>8}")
    for person, (photos, tried, used) in stats.items():
        print(f"{person:<20}{photos:>8}{tried:>8}{used:>8}" + ("   <-- no face found!" if used == 0 else ""))
    print(f"\nsaved {len(names)} encodings for {len(stats)} people -> {args.out}")


if __name__ == "__main__":
    main()
