"use client";

import { motion } from "motion/react";
import { LinkButton } from "@/components/ui/button";
import { springs } from "@/lib/utils";

const STEPS = [
  { icon: "📷", title: "Camera frame", body: "Your webcam stream stays on the device. Nothing is uploaded, ever." },
  { icon: "✋", title: "21 hand keypoints", body: "MediaPipe Hand Landmarker (WASM + GPU) finds 3-D joints in about 20 ms." },
  { icon: "🧠", title: "Custom MLP", body: "A 53k-parameter network trained in PyTorch reads the letter in under 0.1 ms with onnxruntime-web." },
  { icon: "🔊", title: "Words & speech", body: "A smoothing + debounce state machine types letters, adds spaces and speaks each word." },
];

export default function HowItWorks() {
  return (
    <section className="flex flex-col gap-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={springs.soft}
        className="flex flex-wrap items-end justify-between gap-4"
      >
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">How it works</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">From a hand to a voice in four steps</h2>
        </div>
        <LinkButton href="/metrics" variant="glass" size="sm">Training results →</LinkButton>
      </motion.div>
      <motion.ol
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-80px" }}
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.09 } } }}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        {STEPS.map((s, i) => (
          <motion.li
            key={s.title}
            variants={{ hidden: { opacity: 0, y: 30, scale: 0.95 }, show: { opacity: 1, y: 0, scale: 1, transition: springs.bouncy } }}
            whileHover={{ y: -6, rotate: i % 2 ? 0.6 : -0.6 }}
            className="glass group relative overflow-hidden rounded-3xl p-5"
          >
            <span className="absolute right-4 top-3 font-display text-5xl font-extrabold text-white/[0.04] transition-colors group-hover:text-violet-400/10">
              {i + 1}
            </span>
            <motion.div
              whileHover={{ scale: 1.2, rotate: -8 }}
              transition={springs.wobble}
              className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-violet-500/30 to-fuchsia-500/20 text-2xl ring-1 ring-white/10"
            >
              {s.icon}
            </motion.div>
            <h3 className="font-display text-lg font-semibold">{s.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{s.body}</p>
          </motion.li>
        ))}
      </motion.ol>
    </section>
  );
}
