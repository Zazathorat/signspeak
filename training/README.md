# SignSpeak training pipeline

Reproduces `public/model/signspeak_mlp.onnx` and `public/model/metrics.json` from scratch in under 2 minutes on a laptop CPU.

```bash
# from the repository root
python -m venv .venv
.venv/Scripts/activate            # Windows  (source .venv/bin/activate on macOS/Linux)
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r training/requirements.txt

python training/download_data.py      # ~150 MB -> data_raw/ (both datasets + hand_landmarker.task)
python training/extract_landmarks.py  # MediaPipe on 720 photos + 2,122 landmark files -> data/landmarks.npz
python training/train.py              # train, evaluate, export ONNX, write metrics + plots
```

| Step | Script | Output |
|---|---|---|
| Download | `download_data.py` | `data_raw/asl_letters/` (images), `data_raw/asl_now/` (JSON landmarks), `data_raw/hand_landmarker.task` |
| Landmarks | `extract_landmarks.py` | `data/landmarks.npz` with `X (N,21,3)`, `y`, `source` |
| Train + eval | `train.py` | `training/artifacts/{signspeak_mlp.onnx, metrics.json, confusion_matrix.png, training_curves.png}`, copied to `public/model/` |

Everything is seeded (`SEED = 42`), so re-running gives the same split and, on the same hardware, the same numbers.

## Normalisation contract

`normalize()` in `train.py` and `normalizeLandmarks()` in `src/lib/normalize.ts` must stay identical:

1. multiply x and z by the frame aspect ratio (width / height) so all axes share units
2. subtract the wrist (landmark 0)
3. divide by the largest wrist→landmark distance in the xy plane
4. flatten to 63 floats

## Datasets and licences

| Source | Licence | What it is |
|---|---|---|
| [EitanG98/asl_letters](https://huggingface.co/datasets/EitanG98/asl_letters) | Unlicense | 720 photos, 26 letters. Landmarks extracted here with MediaPipe (672 hands found). |
| [sid220/asl-now-fingerspelling](https://huggingface.co/datasets/sid220/asl-now-fingerspelling) | MIT | 2,122 MediaPipe landmark sets from several signers, recorded with the MediaPipe web tracker. |
| [MediaPipe hand_landmarker.task](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) | Apache-2.0 | Hand detection + 21-keypoint model. |

Raw data is not committed; `download_data.py` fetches it. See `THIRD_PARTY_NOTICES.md` in the repository root.
