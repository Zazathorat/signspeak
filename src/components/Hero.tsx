"use client";

import { motion } from "motion/react";
import { LinkButton } from "@/components/ui/button";
import { CountUp } from "@/components/ui/count-up";
import { springs } from "@/lib/utils";

const HEADLINE = ["Sign", "it."];
const HEADLINE2 = ["SignSpeak", "says", "it."];
const FLOAT = ["H", "E", "L", "L", "O"];

type Props = { accuracy: number; params: number; latencyMs: number; sizeKb: number };

export default function Hero({ accuracy, params, latencyMs, sizeKb }: Props) {
  const word = (w: string, i: number, gradient = false) => (
    <motion.span
      key={`${w}-${i}`}
      className={`inline-block ${gradient ? "text-gradient" : ""}`}
      initial={{ opacity: 0, y: 40, rotate: -6, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
      transition={{ ...springs.bouncy, delay: 0.08 + i * 0.09 }}
    >
      {w}&nbsp;
    </motion.span>
  );

  const stats = [
    { label: "test accuracy", node: <CountUp value={accuracy * 100} decimals={1} suffix="%" /> },
    { label: "per prediction", node: <CountUp value={latencyMs} decimals={2} suffix=" ms" /> },
    { label: "model size", node: <CountUp value={sizeKb} suffix=" KB" /> },
    { label: "parameters", node: <CountUp value={params / 1000} decimals={1} suffix="k" /> },
  ];

  return (
    <section className="relative grid items-center gap-10 pb-4 pt-2 lg:grid-cols-[1.25fr_1fr] lg:pt-8">
      <div className="flex flex-col gap-6">
        <motion.span
          initial={{ opacity: 0, y: -10, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={springs.bouncy}
          className="inline-flex w-fit items-center gap-2 rounded-full border border-violet-300/20 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-200 backdrop-blur"
        >
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          Custom-trained model · runs 100% in your browser
        </motion.span>

        <h1 className="font-display text-5xl font-extrabold leading-[1.02] tracking-tight sm:text-6xl xl:text-[4.1rem]">
          <span className="block">{HEADLINE.map((w, i) => word(w, i))}</span>
          <span className="block">{HEADLINE2.map((w, i) => word(w, i + 2, true))}</span>
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...springs.soft, delay: 0.45 }}
          className="max-w-xl text-lg leading-relaxed text-zinc-400"
        >
          Fingerspell the ASL alphabet to your webcam and watch it become words and speech, live. Hand keypoints from MediaPipe,
          read by a neural network trained from scratch in PyTorch.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...springs.soft, delay: 0.55 }}
          className="flex flex-wrap gap-3"
        >
          <LinkButton href="#translator" variant="primary" size="lg">
            Start translating
            <span aria-hidden>→</span>
          </LinkButton>
          <LinkButton href="/metrics" variant="glass" size="lg">
            See how it was trained
          </LinkButton>
        </motion.div>

        <motion.dl
          initial="hidden"
          animate="show"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.65 } } }}
          className="grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-4"
        >
          {stats.map((s) => (
            <motion.div
              key={s.label}
              variants={{ hidden: { opacity: 0, y: 14, scale: 0.95 }, show: { opacity: 1, y: 0, scale: 1, transition: springs.bouncy } }}
              className="glass rounded-2xl px-3 py-2.5"
            >
              <dd className="font-display text-xl font-bold">{s.node}</dd>
              <dt className="text-[11px] uppercase tracking-wider text-zinc-500">{s.label}</dt>
            </motion.div>
          ))}
        </motion.dl>
      </div>

      {/* floating letter tiles */}
      <div className="relative hidden h-[340px] lg:block" aria-hidden>
        <div className="absolute inset-8 rounded-full bg-gradient-to-br from-violet-600/30 to-fuchsia-600/20 blur-3xl" />
        {FLOAT.map((ch, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, scale: 0.4, y: 60 }}
            animate={{ opacity: 1, scale: 1, y: [0, -14, 0] }}
            transition={{
              opacity: { delay: 0.4 + i * 0.12, duration: 0.3 },
              scale: { ...springs.bouncy, delay: 0.4 + i * 0.12 },
              y: { duration: 3.2 + i * 0.35, repeat: Infinity, ease: "easeInOut", delay: 0.4 + i * 0.12 },
            }}
            className="glass absolute grid h-20 w-20 place-items-center rounded-2xl font-display text-4xl font-extrabold shadow-[0_20px_50px_-15px_rgba(192,38,211,0.6)]"
            style={{ left: `${4 + i * 18}%`, top: `${[42, 26, 16, 26, 42][i]}%`, rotate: `${[-10, -5, 0, 5, 10][i]}deg` }}
          >
            <span className="text-gradient">{ch}</span>
          </motion.div>
        ))}
        <motion.div
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...springs.bouncy, delay: 1.1 }}
          className="glass absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-4 py-2 text-sm text-zinc-300"
        >
          <span>🔊</span> “hello”
        </motion.div>
      </div>
    </section>
  );
}
