<div align="center">

# 🤟 SignSpeak

**Real-time ASL fingerspelling → text → speech, running 100% in the browser with a model I trained myself.**

### [▶ Live demo: https://signspeak-flame.vercel.app](https://signspeak-flame.vercel.app)

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss&logoColor=white)
![PyTorch](https://img.shields.io/badge/PyTorch-2.16-ee4c2c?logo=pytorch&logoColor=white)
![ONNX Runtime Web](https://img.shields.io/badge/onnxruntime--web-1.31-005ced?logo=onnx&logoColor=white)
![MediaPipe](https://img.shields.io/badge/MediaPipe-Hand%20Landmarker-0097a7?logo=google&logoColor=white)
![Vercel](https://img.shields.io/badge/deployed%20on-Vercel-000?logo=vercel)

**97.4% test accuracy · 0.972 macro-F1 · 53k-parameter MLP · 215 KB model · 0.07 ms per prediction in the browser**

</div>

---

## Demo

![SignSpeak spelling "HI BY": each recognised letter springs into the sentence as a tile, with a glowing hand skeleton, a live confidence ring and bar, and a toast after the first word](docs/demo.gif)

<sub>Recorded from the production build with the built-in <code>/#demo=HI,BY</code> deep link, which runs the sample photos through the real pipeline (no webcam needed).</sub>

## Screenshots

| Landing | Translator |
|---|---|
| ![Landing hero with an animated headline, CTA buttons, count-up stats and floating H-E-L-L-O tiles](docs/hero.jpg) | ![Translator: the glowing hand skeleton over the letter Y at 98% confidence, with the sentence HI BY as tiles](docs/translator.jpg) |

| Model metrics page | Mobile |
|---|---|
| ![Metrics page: count-up KPI tiles, animated per-class F1 dot plot, interactive confusion matrix, baselines, training curves](docs/metrics.jpg) | <img src="docs/mobile.jpg" alt="Mobile layout of the home page" width="260"> |

| Confusion matrix (test set, from `train.py`) | Training curves |
|---|---|
| ![confusion matrix](docs/confusion_matrix.png) | ![training curves](docs/training_curves.png) |

## Features

- **Live webcam inference**: hand skeleton overlay, bounding box with the predicted letter and confidence, and the top-3 letters with probabilities.
- **Type a sentence by signing**: hold a letter for 0.65 s to type it, drop your hand to add a space, and keep holding to repeat a letter (H‑E‑L‑L‑O).
- **Text-to-speech**: each finished word is spoken (Web Speech API), plus a Speak button for the whole sentence. Keyboard shortcuts: Space, ⌫, Enter, Esc.
- **No webcam? Try the sample photos**: one click runs the full pipeline on a still image.
- **Metrics page** built from the real `metrics.json`: per-class F1, an interactive confusion matrix, baselines, cross-source generalisation and training curves.
- **On-device benchmark**: measures MLP and hand-tracker latency on *your* hardware.
- **Private by design**: no server, no API keys, no uploads. The WASM runtimes and both models are self-hosted static files.

### UI and motion design

- **Spring physics everywhere** ([Motion](https://motion.dev)): shared spring presets (`src/lib/utils.ts`) drive the staggered page and card entrances, hover lift, button press squish, the sliding nav and mode pills, and in-view chart reveals.
- **Letters as tiles**: each recognised letter springs into the sentence as a key-cap tile; backspace pops it out; words reflow with layout animations.
- **Live feedback**: the confidence bar wobbles on an under-damped spring and turns green above 80%, the top-3 list re-orders with layout animation, the hold-to-type ring fills, and the hand skeleton glows (canvas shadow blur).
- **Polished states**: skeleton loaders while the models load, friendly empty and error states, toast notifications (sonner), and a confetti burst on completed words.
- **Look**: dark aurora gradient background, glass cards, Bricolage Grotesque display type with Geist, and shadcn-style `Button` and `Card` primitives (cva + tailwind-merge).
- **Respects `prefers-reduced-motion`**: `MotionConfig reducedMotion="user"` plus CSS fallbacks turn off the aurora drift, shimmer, confetti and entrance motion.
- **Measured smoothness** (headless Edge, 1400×900, frame-time sampler): home page scroll **121 fps** average with a p95 frame time of 8.3 ms; metrics page scroll **93 fps** with p95 16.1 ms. The 676 confusion-matrix cells animate in CSS, and the glass cards avoid `backdrop-filter`, to stay inside the 60 fps budget. Layout was checked at 390 px wide with no horizontal overflow and no console errors.

## How it works

```mermaid
flowchart LR
  subgraph Training["Offline training (Python, training/)"]
    D1["EitanG98/asl_letters<br/>720 photos · Unlicense"] --> MP1["MediaPipe Hand Landmarker<br/>21 × (x, y, z)"]
    D2["sid220/asl-now<br/>2,122 landmark sets · MIT"] --> N1
    MP1 --> N1["Normalise<br/>wrist-centred · scale-free"]
    N1 --> AUG["Augment<br/>mirror · rotate · stretch · jitter"]
    AUG --> T["PyTorch MLP<br/>63→256→128→26"]
    T --> EV["Eval: acc · F1 · confusion<br/>baselines · cross-source"]
    T --> X["Export ONNX<br/>(softmax included)"]
  end
  subgraph Browser["In the browser (Next.js, src/)"]
    CAM["Webcam frame"] --> MP2["MediaPipe Tasks Vision<br/>WASM + GPU delegate"]
    MP2 --> N2["normalize.ts<br/>(same maths)"]
    N2 --> ORT["onnxruntime-web<br/>WASM backend"]
    ORT --> SM["LetterSmoother<br/>EMA · hold · debounce"]
    SM --> TXT["Sentence"] --> TTS["speechSynthesis 🔊"]
  end
  X -- "signspeak_mlp.onnx (215 KB)" --> ORT
```

1. **Hand keypoints.** MediaPipe's Hand Landmarker finds 21 3-D keypoints per frame. Training on keypoints instead of pixels makes the classifier tiny and robust to lighting, skin tone and background.
2. **Normalisation.** Keypoints are converted to the same units on every axis (x and z × aspect ratio), centred on the wrist and divided by hand size. The Python ([`train.py`](training/train.py)) and TypeScript ([`normalize.ts`](src/lib/normalize.ts)) code are kept identical, and an ONNX parity check confirms the export: **100% identical predictions** between PyTorch and ONNX Runtime on the test set.
3. **Model.** A 3-layer MLP (BatchNorm + GELU + Dropout 0.3), trained for 400 epochs with AdamW, a OneCycle schedule and label smoothing. Random mirroring makes it work for **either hand** (96.9% accuracy on the mirrored test set).
4. **From letters to words.** [`smoother.ts`](src/lib/smoother.ts) is a small state machine. An exponential moving average removes flicker. A letter is typed only after it has been the stable top-1 above 60% confidence for 650 ms. The same letter is not typed twice until the hand changes shape or leaves the frame (or is held 1.6 s more for double letters). An absent hand for 1.3 s types a space and speaks the finished word.

## Results (measured)

All model numbers come from [`training/train.py`](training/train.py) on a held-out, stratified test split of **417 samples** (seed 42) that was never used for training or checkpoint selection.

| Metric | Value |
|---|---|
| **Test accuracy** | **97.4%** |
| Macro F1 (26 letters) | 0.972 |
| Test accuracy, mirrored (left-hand) | 96.9% |
| Test accuracy by source: webcam landmarks / photos | 99.1% / 91.9% |
| Baselines on the same features: logistic regression / k-NN | 88.0% / 86.3% |
| Cross-source (train on one source, test on the other) | 74.9% / 77.2% |
| Hardest letters (F1) | P 0.90, E 0.92, B 0.93 |
| Parameters / ONNX size | 53,402 / 215 KB |
| Training time | 43.5 s on a laptop CPU (400 epochs) |

**Latency**, measured with the in-app benchmark (`/metrics`) in Chromium on a Windows laptop with an RTX 4050:

| Stage | Time |
|---|---|
| MLP inference (onnxruntime-web, WASM, 1 thread) | **0.074 ms** mean · 0.20 ms p95 (1,000 runs) |
| Hand landmarks (MediaPipe, GPU delegate) | 22.5 ms per image |
| Cold load (WASM runtimes + both models) | 645 ms from the Vercel deployment · 602 ms on localhost |
| Sample photos end-to-end | 8 / 8 correct |
| Python ONNX Runtime (CPU) | 0.027 ms per sample |

The hand tracker, not the classifier, sets the frame rate. The classifier costs less than 0.5% of the per-frame budget.

**Honest limitations:** J and Z are motion letters; the datasets capture them as static handshapes, so the model reads their final pose. The cross-source numbers show that new cameras and signers cost accuracy, which is the main thing more data would fix.

## Tech stack

| Layer | Tools |
|---|---|
| Training | Python 3.14, PyTorch 2.16, MediaPipe 1.5 (Tasks API), scikit-learn (metrics + baselines), ONNX / ONNX Runtime, Matplotlib |
| Web app | Next.js 16 (App Router, static prerendering), React 19, TypeScript, Tailwind CSS 4, Motion (spring animations), sonner (toasts), canvas-confetti, shadcn-style primitives (cva + tailwind-merge) |
| Inference | `@mediapipe/tasks-vision` (WASM + WebGL GPU delegate), `onnxruntime-web` (WASM) |
| Audio | Web Speech API (`speechSynthesis`) |
| Hosting | Vercel (static, zero server cost) |

## Project structure

```
signspeak/
├── training/                 # reproducible ML pipeline (see training/README.md)
│   ├── download_data.py      # fetch both datasets + MediaPipe model
│   ├── extract_landmarks.py  # images -> 21x3 landmarks
│   ├── train.py              # train, evaluate, export ONNX + metrics.json
│   └── requirements.txt
├── public/model/             # signspeak_mlp.onnx, metrics.json, hand_landmarker.task
├── public/samples/           # sample photos (Unlicense dataset)
├── scripts/copy-wasm.mjs     # self-hosts the WASM runtimes at build time
└── src/
    ├── app/                  # / (translator) and /metrics
    ├── components/           # Hero, Translator (+ PredictionPanel, SentenceTiles), Charts, Benchmark, ui/ primitives
    └── lib/                  # normalize, classifier, handTracker, smoother, speech
```

## Run it locally

```bash
npm install
npm run dev            # http://localhost:3000
```

Re-train the model (optional; this overwrites `public/model/`):

```bash
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r training/requirements.txt
python training/download_data.py && python training/extract_landmarks.py && python training/train.py
```

## Credits and licences

Code: MIT ([LICENSE](LICENSE)). Data and models: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Training data comes from [EitanG98/asl_letters](https://huggingface.co/datasets/EitanG98/asl_letters) (Unlicense) and [sid220/asl-now-fingerspelling](https://huggingface.co/datasets/sid220/asl-now-fingerspelling) (MIT). Hand tracking uses Google's [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) (Apache-2.0).

SignSpeak is a learning project for fingerspelling, not a replacement for ASL interpreters: ASL is a full language with grammar, facial expression and movement that go far beyond the alphabet.
