"""Train the SignSpeak fingerspelling classifier (21 hand landmarks -> 26 letters).

Pipeline
  1. load data/landmarks.npz (from extract_landmarks.py)
  2. normalise every hand: wrist at origin, scale by the largest wrist->landmark xy distance
     (identical code lives in the web app: src/lib/normalize.ts)
  3. stratified 70/15/15 train/val/test split (by letter AND source, seed 42)
  4. train a small MLP in PyTorch with geometric augmentation (mirror, rotation, scale,
     x-stretch, jitter); keep the best epoch by validation accuracy
  5. report test accuracy, macro-F1, per-class F1, confusion matrix, baselines,
     a cross-source generalisation check and ONNX Runtime latency
  6. export model.onnx (softmax included) + metrics.json, and copy both to public/model/

Usage:  python training/train.py [--data data/landmarks.npz] [--epochs 400]
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import string
import time

import numpy as np
import torch
import torch.nn as nn

LETTERS = list(string.ascii_uppercase)
SEED = 42
# asl_now was recorded in a browser webcam stream; 640x480 (4:3) is the getUserMedia default.
ASL_NOW_ASPECT = 4 / 3


# ----------------------------------------------------------------------------- data
def normalize(X: np.ndarray) -> np.ndarray:
    """(N,21,3) -> (N,63). Wrist-centred, scale-invariant. Mirrors src/lib/normalize.ts."""
    P = X - X[:, :1, :]
    scale = np.linalg.norm(P[:, :, :2], axis=2).max(axis=1)
    P = P / np.maximum(scale, 1e-6)[:, None, None]
    return P.reshape(len(P), -1).astype(np.float32)


def stratified_split(y, src, rng, frac=(0.7, 0.15, 0.15)):
    tr, va, te = [], [], []
    for key in sorted(set(zip(y.tolist(), src.tolist()))):
        idx = np.where((y == key[0]) & (src == key[1]))[0]
        rng.shuffle(idx)
        n = len(idx)
        n_te = max(1, round(n * frac[2]))
        n_va = max(1, round(n * frac[1]))
        te += idx[:n_te].tolist()
        va += idx[n_te:n_te + n_va].tolist()
        tr += idx[n_te + n_va:].tolist()
    return np.array(tr), np.array(va), np.array(te)


def augment(X: torch.Tensor) -> torch.Tensor:
    """Random geometric augmentation on raw (B,21,3) landmarks, before normalisation."""
    B = X.shape[0]
    X = X - X[:, :1, :]
    # mirror (left vs right hand) with p=0.5
    flip = (torch.rand(B, 1, 1) < 0.5).float() * -2 + 1
    X = torch.cat([X[:, :, :1] * flip, X[:, :, 1:]], dim=2)
    # in-plane rotation +-20 deg
    th = (torch.rand(B) * 2 - 1) * np.deg2rad(20)
    c, s = torch.cos(th), torch.sin(th)
    x, yy = X[:, :, 0], X[:, :, 1]
    X = torch.stack([c[:, None] * x - s[:, None] * yy, s[:, None] * x + c[:, None] * yy, X[:, :, 2]], dim=2)
    # anisotropic stretch (unknown camera aspect / perspective) and z scale
    sx = torch.empty(B, 1).uniform_(0.85, 1.15)
    sz = torch.empty(B, 1).uniform_(0.7, 1.3)
    X = torch.stack([X[:, :, 0] * sx, X[:, :, 1], X[:, :, 2] * sz], dim=2)
    # small per-landmark jitter, relative to hand size
    size = X[:, :, :2].norm(dim=2).amax(dim=1).clamp_min(1e-6)
    X = X + torch.randn_like(X) * 0.015 * size[:, None, None]
    return X


def normalize_t(X: torch.Tensor) -> torch.Tensor:
    P = X - X[:, :1, :]
    scale = P[:, :, :2].norm(dim=2).amax(dim=1).clamp_min(1e-6)
    return (P / scale[:, None, None]).reshape(len(P), -1)


# ----------------------------------------------------------------------------- model
class MLP(nn.Module):
    def __init__(self, d_in=63, hidden=(256, 128), n_out=26, p=0.3):
        super().__init__()
        layers, d = [], d_in
        for h in hidden:
            layers += [nn.Linear(d, h), nn.BatchNorm1d(h), nn.GELU(), nn.Dropout(p)]
            d = h
        layers.append(nn.Linear(d, n_out))
        self.net = nn.Sequential(*layers)

    def forward(self, x):
        return self.net(x)


class WithSoftmax(nn.Module):
    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, landmarks):
        return torch.softmax(self.m(landmarks), dim=-1)


def train_mlp(Xtr, ytr, Xva, yva, epochs, log=True):
    torch.manual_seed(SEED)
    model = MLP()
    opt = torch.optim.AdamW(model.parameters(), lr=3e-3, weight_decay=1e-3)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=3e-3, total_steps=epochs * ((len(Xtr) + 127) // 128))
    lossf = nn.CrossEntropyLoss(label_smoothing=0.05)
    Xtr_t, ytr_t = torch.from_numpy(Xtr), torch.from_numpy(ytr)
    Xva_n = torch.from_numpy(normalize(Xva))
    best, best_state, hist = -1.0, None, []
    for ep in range(epochs):
        model.train()
        perm = torch.randperm(len(Xtr_t))
        tot, n = 0.0, 0
        for i in range(0, len(perm), 128):
            b = perm[i:i + 128]
            xb = normalize_t(augment(Xtr_t[b]))
            loss = lossf(model(xb), ytr_t[b])
            opt.zero_grad()
            loss.backward()
            opt.step()
            sched.step()
            tot += loss.item() * len(b)
            n += len(b)
        model.eval()
        with torch.no_grad():
            va_acc = (model(Xva_n).argmax(1).numpy() == yva).mean()
        hist.append({"epoch": ep + 1, "train_loss": tot / n, "val_acc": float(va_acc)})
        if va_acc >= best:
            best, best_state = va_acc, {k: v.clone() for k, v in model.state_dict().items()}
        if log and (ep + 1) % 50 == 0:
            print(f"epoch {ep + 1:4d}  loss {tot / n:.4f}  val_acc {va_acc:.4f}")
    model.load_state_dict(best_state)
    model.eval()
    return model, hist, float(best)


def predict(model, X):
    with torch.no_grad():
        return model(torch.from_numpy(normalize(X))).argmax(1).numpy()


# ----------------------------------------------------------------------------- main
def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data/landmarks.npz")
    ap.add_argument("--epochs", type=int, default=400)
    ap.add_argument("--out", default="training/artifacts")
    ap.add_argument("--public", default="public/model")
    args = ap.parse_args()

    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
    from sklearn.neighbors import KNeighborsClassifier

    torch.set_num_threads(max(1, os.cpu_count() or 1))
    d = np.load(args.data)
    X, y, src = d["X"].copy(), d["y"], d["source"]
    X[src == "asl_now", :, 0] *= ASL_NOW_ASPECT  # same units for x and y
    X[src == "asl_now", :, 2] *= ASL_NOW_ASPECT
    rng = np.random.default_rng(SEED)
    tr, va, te = stratified_split(y, src, rng)
    print(f"samples: {len(X)}  train {len(tr)}  val {len(va)}  test {len(te)}")

    t0 = time.perf_counter()
    model, hist, best_val = train_mlp(X[tr], y[tr], X[va], y[va], args.epochs)
    train_time = time.perf_counter() - t0
    print(f"trained in {train_time:.1f}s, best val acc {best_val:.4f}")

    pred = predict(model, X[te])
    acc = accuracy_score(y[te], pred)
    macro_f1 = f1_score(y[te], pred, average="macro")
    rep = classification_report(y[te], pred, labels=range(26), target_names=LETTERS, output_dict=True, zero_division=0)
    cm = confusion_matrix(y[te], pred, labels=range(26))
    mirrored = X[te].copy()
    mirrored[:, :, 0] *= -1
    acc_mirror = accuracy_score(y[te], predict(model, mirrored))
    per_source = {s: float(accuracy_score(y[te][src[te] == s], pred[src[te] == s])) for s in ("asl_letters", "asl_now")}
    print(f"TEST accuracy {acc:.4f}  macro-F1 {macro_f1:.4f}  mirrored-hand acc {acc_mirror:.4f}  per-source {per_source}")
    print(classification_report(y[te], pred, labels=range(26), target_names=LETTERS, zero_division=0, digits=3))

    # baselines on the same normalised features
    Ntr, Nte = normalize(X[tr]), normalize(X[te])
    base = {
        "logistic_regression": float(accuracy_score(y[te], LogisticRegression(max_iter=3000, C=10).fit(Ntr, y[tr]).predict(Nte))),
        "knn_k5": float(accuracy_score(y[te], KNeighborsClassifier(5).fit(Ntr, y[tr]).predict(Nte))),
    }
    print("baselines:", base)

    # cross-source generalisation: train on one source, test on the other (no data from it seen)
    cross = {}
    for a, b in (("asl_now", "asl_letters"), ("asl_letters", "asl_now")):
        ia, ib = np.where(src == a)[0], np.where(src == b)[0]
        rng2 = np.random.default_rng(SEED)
        ia = rng2.permutation(ia)
        cut = int(len(ia) * 0.85)
        m2, _, _ = train_mlp(X[ia[:cut]], y[ia[:cut]], X[ia[cut:]], y[ia[cut:]], max(100, args.epochs // 2), log=False)
        cross[f"train_{a}_test_{b}"] = float(accuracy_score(y[ib], predict(m2, X[ib])))
    print("cross-source:", cross)

    # ------------------------------------------------------------------ export
    os.makedirs(args.out, exist_ok=True)
    onnx_path = os.path.join(args.out, "signspeak_mlp.onnx")
    wrapped = WithSoftmax(model).eval()
    dummy = torch.zeros(1, 63)
    torch.onnx.export(wrapped, (dummy,), onnx_path, input_names=["landmarks"], output_names=["probs"],
                      dynamic_axes={"landmarks": {0: "batch"}, "probs": {0: "batch"}}, opset_version=17, dynamo=False)

    import onnxruntime as ort
    sess = ort.InferenceSession(onnx_path, providers=["CPUExecutionProvider"])
    Nte32 = Nte.astype(np.float32)
    onnx_pred = sess.run(None, {"landmarks": Nte32})[0].argmax(1)
    parity = float((onnx_pred == pred).mean())
    one = Nte32[:1]
    for _ in range(50):
        sess.run(None, {"landmarks": one})
    t0 = time.perf_counter()
    reps = 2000
    for _ in range(reps):
        sess.run(None, {"landmarks": one})
    lat_ms = (time.perf_counter() - t0) * 1000 / reps
    n_params = sum(p.numel() for p in model.parameters())
    size_kb = os.path.getsize(onnx_path) / 1024
    print(f"ONNX parity {parity:.4f}, ORT CPU latency {lat_ms:.4f} ms/sample, params {n_params}, size {size_kb:.1f} KB")

    metrics = {
        "letters": LETTERS,
        "dataset": {
            "total": int(len(X)), "train": int(len(tr)), "val": int(len(va)), "test": int(len(te)),
            "per_source": {s: int((src == s).sum()) for s in ("asl_letters", "asl_now")},
            "images_total": int(d["n_images"]),
            "per_class": np.bincount(y, minlength=26).tolist(),
        },
        "test_accuracy": float(acc), "test_macro_f1": float(macro_f1), "best_val_accuracy": best_val,
        "test_accuracy_mirrored_hand": float(acc_mirror), "test_accuracy_per_source": per_source,
        "per_class": {L: {"precision": rep[L]["precision"], "recall": rep[L]["recall"], "f1": rep[L]["f1-score"],
                          "support": int(rep[L]["support"])} for L in LETTERS},
        "confusion_matrix": cm.tolist(),
        "baselines": base, "cross_source": cross,
        "model": {"arch": "MLP 63-256-128-26 (BatchNorm, GELU, Dropout 0.3)", "params": int(n_params),
                  "onnx_kb": round(size_kb, 1), "ort_cpu_latency_ms": round(lat_ms, 4), "onnx_parity": parity,
                  "epochs": args.epochs, "train_seconds": round(train_time, 1)},
        "history": hist,
    }
    with open(os.path.join(args.out, "metrics.json"), "w") as f:
        json.dump(metrics, f, indent=1)

    plot(metrics, args.out)
    os.makedirs(args.public, exist_ok=True)
    shutil.copy(onnx_path, os.path.join(args.public, "signspeak_mlp.onnx"))
    shutil.copy(os.path.join(args.out, "metrics.json"), os.path.join(args.public, "metrics.json"))
    print("artifacts written to", args.out, "and", args.public)


def plot(m, out):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    plt.style.use("dark_background")
    cm = np.array(m["confusion_matrix"], float)
    cmn = cm / np.maximum(cm.sum(1, keepdims=True), 1)
    fig, ax = plt.subplots(figsize=(9, 8), dpi=120)
    ax.imshow(cmn, cmap="magma", vmin=0, vmax=1)
    ax.set_xticks(range(26), m["letters"])
    ax.set_yticks(range(26), m["letters"])
    ax.set_xlabel("predicted")
    ax.set_ylabel("true")
    ax.set_title(f"SignSpeak test confusion matrix (acc {m['test_accuracy'] * 100:.1f}%)")
    for i in range(26):
        for j in range(26):
            if cm[i, j]:
                ax.text(j, i, int(cm[i, j]), ha="center", va="center", fontsize=6,
                        color="black" if cmn[i, j] > 0.5 else "white")
    fig.tight_layout()
    fig.savefig(os.path.join(out, "confusion_matrix.png"))
    plt.close(fig)

    h = m["history"]
    fig, ax1 = plt.subplots(figsize=(8, 4), dpi=120)
    ax1.plot([e["epoch"] for e in h], [e["train_loss"] for e in h], color="#a78bfa", label="train loss")
    ax1.set_xlabel("epoch")
    ax1.set_ylabel("train loss")
    ax2 = ax1.twinx()
    ax2.plot([e["epoch"] for e in h], [e["val_acc"] for e in h], color="#34d399", label="val acc")
    ax2.set_ylabel("val accuracy")
    fig.legend(loc="center right")
    fig.tight_layout()
    fig.savefig(os.path.join(out, "training_curves.png"))
    plt.close(fig)


if __name__ == "__main__":
    main()
