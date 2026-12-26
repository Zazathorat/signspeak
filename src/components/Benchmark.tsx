"use client";

import { useState } from "react";
import { classify, loadClassifier } from "@/lib/classifier";
import { activeDelegate, loadHandLandmarker } from "@/lib/handTracker";
import { normalizeLandmarks, LETTERS } from "@/lib/normalize";

type Result = {
  coldLoadMs: number;
  mlpMs: number;
  mlpP95: number;
  handMs: number;
  delegate: string;
  correct: number;
  total: number;
};

const SAMPLES = ["A", "B", "H", "I", "L", "V", "W", "Y"];

function pct(arr: number[], q: number) {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

/** Measures real in-browser latency on the visitor's device. */
export default function Benchmark() {
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setErr(null);
    try {
      const t0 = performance.now();
      const [session, hand] = await Promise.all([loadClassifier(), loadHandLandmarker("IMAGE")]);
      const coldLoadMs = performance.now() - t0;

      const imgs = await Promise.all(
        SAMPLES.map(async (L) => {
          const im = new Image();
          im.src = `/samples/${L}.jpg`;
          await im.decode();
          return im;
        }),
      );
      const feats: Float32Array[] = [];
      const handTimes: number[] = [];
      for (let r = 0; r < 3; r++) {
        for (const im of imgs) {
          const a = performance.now();
          const out = hand.detect(im);
          handTimes.push(performance.now() - a);
          if (r === 0 && out.landmarks[0]) feats.push(normalizeLandmarks(out.landmarks[0], im.naturalWidth / im.naturalHeight));
        }
      }
      let correct = 0;
      for (let i = 0; i < feats.length; i++) {
        const p = await classify(session, feats[i]);
        let b = 0;
        for (let k = 1; k < p.length; k++) if (p[k] > p[b]) b = k;
        if (LETTERS[b] === SAMPLES[i]) correct++;
      }
      const f = feats[0] ?? new Float32Array(63);
      for (let i = 0; i < 50; i++) await classify(session, f);
      const times: number[] = [];
      for (let i = 0; i < 1000; i++) {
        const a = performance.now();
        await classify(session, f);
        times.push(performance.now() - a);
      }
      setRes({
        coldLoadMs,
        mlpMs: times.reduce((a, b) => a + b, 0) / times.length,
        mlpP95: pct(times, 0.95),
        handMs: handTimes.slice(imgs.length).reduce((a, b) => a + b, 0) / (handTimes.length - imgs.length),
        delegate: activeDelegate ?? "?",
        correct,
        total: SAMPLES.length,
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        onClick={run}
        disabled={busy}
        className="rounded-xl bg-violet-500 px-4 py-2 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60"
      >
        {busy ? "Benchmarking…" : res ? "Run again" : "Run in-browser benchmark"}
      </button>
      {err && <p className="mt-3 text-sm text-red-300">{err}</p>}
      {res && (
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4" data-testid="bench">
          <div className="rounded-xl bg-white/5 p-3"><dt className="text-zinc-500">MLP (onnxruntime-web)</dt><dd className="font-mono text-lg">{res.mlpMs.toFixed(3)} ms</dd><dd className="text-xs text-zinc-500">p95 {res.mlpP95.toFixed(3)} ms · 1000 runs</dd></div>
          <div className="rounded-xl bg-white/5 p-3"><dt className="text-zinc-500">Hand landmarks</dt><dd className="font-mono text-lg">{res.handMs.toFixed(1)} ms</dd><dd className="text-xs text-zinc-500">{res.delegate} delegate · per image</dd></div>
          <div className="rounded-xl bg-white/5 p-3"><dt className="text-zinc-500">Cold model load</dt><dd className="font-mono text-lg">{Math.round(res.coldLoadMs)} ms</dd><dd className="text-xs text-zinc-500">WASM + both models</dd></div>
          <div className="rounded-xl bg-white/5 p-3"><dt className="text-zinc-500">Sample photos</dt><dd className="font-mono text-lg">{res.correct}/{res.total}</dd><dd className="text-xs text-zinc-500">end-to-end correct</dd></div>
        </dl>
      )}
    </div>
  );
}
