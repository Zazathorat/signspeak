"""Turn both raw sources into one landmark array.

* asl_letters images -> MediaPipe Hand Landmarker (Tasks API, IMAGE mode) -> 21x3 landmarks.
  x is rescaled by the image aspect ratio so that x and y are in the same units.
* asl_now JSON files are already MediaPipe landmarks (x, y in [0,1], z relative to wrist).

Output: data/landmarks.npz with
    X      float32 (N, 21, 3)  raw (un-normalised) landmarks
    y      int64   (N,)        letter index 0..25
    source <U12    (N,)        "asl_letters" | "asl_now"

Usage:  python training/extract_landmarks.py --raw data_raw --out data/landmarks.npz
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import string
import time

import numpy as np

LETTERS = list(string.ascii_uppercase)


def extract_images(raw: str):
    import mediapipe as mp
    from mediapipe.tasks.python import BaseOptions
    from mediapipe.tasks.python.vision import HandLandmarker, HandLandmarkerOptions, RunningMode

    opts = HandLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=os.path.join(raw, "hand_landmarker.task")),
        running_mode=RunningMode.IMAGE,
        num_hands=1,
        min_hand_detection_confidence=0.3,
    )
    X, y, miss = [], [], {}
    paths = sorted(glob.glob(os.path.join(raw, "asl_letters", "train_val", "*", "*.jpg")))
    t0 = time.perf_counter()
    with HandLandmarker.create_from_options(opts) as lm:
        for p in paths:
            letter = os.path.basename(os.path.dirname(p)).upper()
            img = mp.Image.create_from_file(p)
            res = lm.detect(img)
            if not res.hand_landmarks:
                miss[letter] = miss.get(letter, 0) + 1
                continue
            aspect = img.width / img.height
            pts = np.array([[q.x * aspect, q.y, q.z * aspect] for q in res.hand_landmarks[0]], np.float32)
            X.append(pts)
            y.append(LETTERS.index(letter))
    dt = time.perf_counter() - t0
    print(f"asl_letters: {len(X)}/{len(paths)} images had a detected hand "
          f"({len(paths) - len(X)} missed) in {dt:.1f}s ({1000 * dt / max(len(paths), 1):.1f} ms/img)")
    if miss:
        print("  misses per letter:", dict(sorted(miss.items())))
    return X, y, len(paths)


def load_json(raw: str):
    X, y, bad = [], [], 0
    for p in sorted(glob.glob(os.path.join(raw, "asl_now", "*", "*.json"))):
        letter = os.path.basename(os.path.dirname(p)).upper()
        if letter not in LETTERS:
            continue
        try:
            with open(p, encoding="utf-8") as f:
                pts = json.load(f)
            arr = np.array([[float(q["x"]), float(q["y"]), float(q["z"])] for q in pts], np.float32)
        except (ValueError, KeyError, TypeError):
            bad += 1
            continue
        if arr.shape != (21, 3) or not np.isfinite(arr).all():
            bad += 1
            continue
        X.append(arr)
        y.append(LETTERS.index(letter))
    print(f"asl_now: {len(X)} landmark files loaded ({bad} malformed skipped)")
    return X, y


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", default="data_raw")
    ap.add_argument("--out", default="data/landmarks.npz")
    args = ap.parse_args()

    Xi, yi, n_img = extract_images(args.raw)
    Xj, yj = load_json(args.raw)
    X = np.stack(Xi + Xj).astype(np.float32)
    y = np.array(yi + yj, np.int64)
    src = np.array(["asl_letters"] * len(Xi) + ["asl_now"] * len(Xj))
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    np.savez_compressed(args.out, X=X, y=y, source=src, n_images=n_img)
    print(f"saved {X.shape[0]} samples -> {args.out}")
    print("per-class counts:", dict(zip(LETTERS, np.bincount(y, minlength=26).tolist())))


if __name__ == "__main__":
    main()
