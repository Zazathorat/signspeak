"use client";

import { AnimatePresence, motion } from "motion/react";
import { cn, springs } from "@/lib/utils";

export type Pred = { letter: string | null; confidence: number; progress: number; top: { letter: string; p: number }[] };

const R = 34;
const RING = 2 * Math.PI * R;

export default function PredictionPanel({
  pred, mode, active, loading,
}: { pred: Pred; mode: "spell" | "live"; active: boolean; loading: boolean }) {
  const conf = Math.round(pred.confidence * 100);
  const ringValue = mode === "spell" ? pred.progress : pred.confidence;
  const rows = pred.top.length ? pred.top : [null, null, null];
  const status = loading ? "Loading models…" : pred.letter ? `${conf}% confident` : active ? "Show your hand" : "Waiting for input";

  return (
    <div className="glass relative overflow-hidden rounded-3xl p-5">
      <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-fuchsia-500/20 blur-3xl" />
      <div className="flex items-center gap-5">
        <div className="relative h-20 w-20 shrink-0">
          <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90">
            <circle cx="40" cy="40" r={R} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="5" />
            <motion.circle
              cx="40" cy="40" r={R} fill="none" stroke="url(#ringGrad)" strokeWidth="5" strokeLinecap="round"
              strokeDasharray={RING}
              animate={{ strokeDashoffset: RING * (1 - ringValue) }}
              transition={springs.snappy}
              style={{ filter: "drop-shadow(0 0 6px rgba(217,70,239,0.7))" }}
            />
            <defs>
              <linearGradient id="ringGrad" x1="0" x2="1" y1="0" y2="1">
                <stop offset="0" stopColor="#8b5cf6" />
                <stop offset="1" stopColor="#ec4899" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={pred.letter ?? "none"}
                initial={{ scale: 0.2, rotate: -30, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                exit={{ scale: 0.2, rotate: 30, opacity: 0 }}
                transition={springs.bouncy}
                className="font-display text-4xl font-extrabold"
              >
                {pred.letter ?? "·"}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">Prediction</p>
          <p className="font-display text-2xl font-bold tracking-tight">{status}</p>
          <p className="text-xs text-zinc-500">{mode === "spell" ? "Hold a letter steady and the ring fills" : "Raw letter stream; nothing is typed"}</p>
        </div>
      </div>

      {/* live, wobbly confidence bar */}
      <div className="mt-5">
        <div className="mb-1.5 flex justify-between text-[11px] uppercase tracking-wider text-zinc-500">
          <span>confidence</span>
          <span className="font-mono tabular-nums text-zinc-300">{conf}%</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-white/[0.06] ring-1 ring-inset ring-white/5">
          <motion.div
            className={cn(
              "h-full rounded-full bg-gradient-to-r",
              pred.confidence > 0.8 ? "from-emerald-400 to-teal-300" : pred.confidence > 0.6 ? "from-violet-500 to-fuchsia-400" : "from-zinc-500 to-zinc-400",
            )}
            initial={false}
            animate={{ width: `${Math.max(2, conf)}%` }}
            transition={springs.wobble}
            style={{ boxShadow: pred.confidence > 0.8 ? "0 0 16px rgba(52,211,153,0.6)" : "0 0 14px rgba(192,38,211,0.45)" }}
          />
        </div>
      </div>

      <motion.ul layout className="mt-4 space-y-2">
        {rows.map((t, i) => (
          <motion.li key={t ? t.letter : `empty-${i}`} layout transition={springs.snappy} className="flex items-center gap-3 text-sm">
            <span className="w-5 font-display font-bold">{t ? t.letter : "–"}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
              <motion.div
                className={cn("h-full rounded-full", i === 0 ? "bg-gradient-to-r from-violet-500 to-fuchsia-500" : "bg-zinc-500/70")}
                initial={false}
                animate={{ width: `${(t?.p ?? 0) * 100}%` }}
                transition={springs.wobble}
              />
            </div>
            <span className="w-10 text-right font-mono text-xs tabular-nums text-zinc-400">{t ? Math.round(t.p * 100) : 0}%</span>
          </motion.li>
        ))}
      </motion.ul>
    </div>
  );
}
