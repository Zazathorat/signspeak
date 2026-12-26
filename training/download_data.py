"""Download the two permissively licensed ASL alphabet sources used by SignSpeak.

1. EitanG98/asl_letters (Hugging Face, Unlicense): 720 RGB photos of the 26 ASL letters,
   a re-upload of the public-domain Roboflow "American Sign Language Letters" set.
   We run MediaPipe Hand Landmarker on these ourselves (see extract_landmarks.py).
2. sid220/asl-now-fingerspelling (Hugging Face, MIT): ~2.1k samples of 21 MediaPipe
   hand landmarks recorded from several signers with the MediaPipe *web* Hand Landmarker,
   the same extractor the SignSpeak browser app uses.

Also fetches the MediaPipe hand_landmarker.task model (Apache-2.0).

Usage:  python training/download_data.py [--out data_raw]
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import json
import os
import urllib.parse
import urllib.request

HF = "https://huggingface.co"
SOURCES = {
    "asl_letters": "EitanG98/asl_letters",
    "asl_now": "sid220/asl-now-fingerspelling",
}
HAND_MODEL = (
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/"
    "hand_landmarker/float16/latest/hand_landmarker.task"
)


def _get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "signspeak-training"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception:  # noqa: BLE001 - simple retry on flaky networks
            if attempt == 4:
                raise
    raise RuntimeError("unreachable")


def list_files(repo: str) -> list[str]:
    meta = json.loads(_get(f"{HF}/api/datasets/{repo}"))
    return [s["rfilename"] for s in meta["siblings"]]


def fetch(repo: str, rel: str, dest_root: str) -> None:
    dest = os.path.join(dest_root, *rel.split("/"))
    if os.path.exists(dest):
        return
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    url = f"{HF}/datasets/{repo}/resolve/main/{urllib.parse.quote(rel)}"
    data = _get(url)
    with open(dest, "wb") as f:
        f.write(data)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data_raw")
    args = ap.parse_args()

    for name, repo in SOURCES.items():
        root = os.path.join(args.out, name)
        files = [
            f for f in list_files(repo)
            if f.lower().endswith((".jpg", ".jpeg", ".png", ".json", ".md"))
            and not f.startswith("ann_")  # bounding-box annotations are not needed
        ]
        print(f"{repo}: {len(files)} files -> {root}")
        with cf.ThreadPoolExecutor(16) as ex:
            list(ex.map(lambda r: fetch(repo, r, root), files))

    model_path = os.path.join(args.out, "hand_landmarker.task")
    if not os.path.exists(model_path):
        with open(model_path, "wb") as f:
            f.write(_get(HAND_MODEL))
    print("done")


if __name__ == "__main__":
    main()
