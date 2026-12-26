"use client";

import { AnimatePresence, motion } from "motion/react";
import { springs } from "@/lib/utils";

/** The typed sentence: every character springs in as a key-cap tile; words wrap together. */
export default function SentenceTiles({ text, placeholder }: { text: string; placeholder: string }) {
  // split into words but keep global char indices for stable keys
  type Word = { chars: { ch: string; i: number }[]; start: number };
  const words: Word[] = [];
  let cur: Word | null = null;
  const chars = [...text];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === " ") {
      if (cur) words.push(cur);
      cur = null;
      words.push({ chars: [{ ch: " ", i }], start: i });
      continue;
    }
    if (!cur) cur = { chars: [], start: i };
    cur.chars.push({ ch, i });
  }
  if (cur) words.push(cur);

  return (
    <div className="flex min-h-32 flex-wrap content-start items-center gap-y-3 rounded-2xl bg-black/25 p-4 ring-1 ring-inset ring-white/5" aria-live="polite" aria-label={text || placeholder}>
      {!text && <span className="text-sm text-zinc-500">{placeholder}</span>}
      <AnimatePresence mode="popLayout" initial={false}>
        {words.map((w) =>
          w.chars[0].ch === " " ? (
            <motion.span key={`sp-${w.start}`} layout initial={{ width: 0 }} animate={{ width: 14 }} exit={{ width: 0 }} className="inline-block h-1" />
          ) : (
            <motion.span key={`w-${w.start}`} layout className="inline-flex gap-1">
              <AnimatePresence mode="popLayout" initial={false}>
                {w.chars.map(({ ch, i }) => (
                  <motion.span
                    key={i}
                    layout
                    initial={{ opacity: 0, y: -26, scale: 0.3, rotate: -18 }}
                    animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.2, y: 12, transition: { duration: 0.15 } }}
                    transition={springs.bouncy}
                    className="grid h-11 w-9 place-items-center rounded-xl border border-white/10 bg-gradient-to-b from-white/[0.14] to-white/[0.04] font-display text-2xl font-bold shadow-[inset_0_-3px_0_rgba(0,0,0,0.35),0_6px_16px_-8px_rgba(139,92,246,0.8)]"
                  >
                    {ch}
                  </motion.span>
                ))}
              </AnimatePresence>
            </motion.span>
          ),
        )}
        <motion.span key="caret" layout className="caret ml-1 inline-block h-8 w-[3px] rounded-full bg-gradient-to-b from-violet-400 to-fuchsia-400" />
      </AnimatePresence>
    </div>
  );
}
