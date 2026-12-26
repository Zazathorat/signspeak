"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { springs } from "@/lib/utils";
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
      toast.success("Benchmark complete", { description: `${correct}/${SAMPLES.length} sample photos correct on this device.` });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      toast.error("Benchmark failed");
    } finally {
      setBusy(false);
    }
  }

  const tiles = res
    ? [
        { t: "MLP (onnxruntime-web)", v: `${res.mlpMs.toFixed(3)} ms`, n: `p95 ${res.mlpP95.toFixed(3)} ms · 1000 runs` },
        { t: "Hand landmarks", v: `${res.handMs.toFixed(1)} ms`, n: `${res.delegate} delegate · per image` },
        { t: "Cold model load", v: `${Math.round(res.coldLoadMs)} ms`, n: "WASM + both models" },
        { t: "Sample photos", v: `${res.correct}/${res.total}`, n: "end-to-end correct" },
      ]
    : [];

  return (
    <div>
      <Button variant="primary" onClick={run} disabled={busy}>
        {busy ? "Benchmarking…" : res ? "↻ Run again" : "⚡ Run in-browser benchmark"}
      </Button>
      {err && <p className="mt-3 text-sm text-red-300" role="alert">{err}</p>}
      {busy && !res && (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}
        </div>
      )}
      {res && (
        <motion.dl
          key={res.mlpMs}
          initial="hidden"
          animate="show"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07 } } }}
          className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4"
          data-testid="bench"
        >
          {tiles.map((x) => (
            <motion.div
              key={x.t}
              variants={{ hidden: { opacity: 0, y: 14, scale: 0.9 }, show: { opacity: 1, y: 0, scale: 1, transition: springs.bouncy } }}
              className="rounded-2xl bg-white/[0.05] p-3 ring-1 ring-inset ring-white/5"
            >
              <dt className="text-xs text-zinc-500">{x.t}</dt>
              <dd className="font-display text-xl font-bold tabular-nums">{x.v}</dd>
              <dd className="text-[11px] text-zinc-500">{x.n}</dd>
            </motion.div>
          ))}
        </motion.dl>
      )}
    </div>
  );
}