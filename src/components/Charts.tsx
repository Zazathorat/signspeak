"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion, useInView } from "motion/react";
import { springs } from "@/lib/utils";

const BAR = "#338ced";
const GRID = "rgba(255,255,255,0.07)";
const AXIS = "#9c9c9c";
// sequential blue ramp (dark surface): near-zero recedes, high values are bright
const RAMP = ["#0e3d7e", "#0f4a96", "#1757ac", "#1b64be", "#2370cd", "#257de0", "#338ced", "#519ced", "#6aabf1", "#84b9f3", "#9dc8f7"];
const rampAt = (t: number) => RAMP[Math.min(RAMP.length - 1, Math.max(0, Math.round(t * (RAMP.length - 1))))];

function Tip({ x, y, children }: { x: string; y: string; children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={springs.snappy}
      className="pointer-events-none absolute z-10 whitespace-nowrap rounded-xl border border-white/10 bg-zinc-900/90 px-2.5 py-1.5 text-xs text-zinc-100 shadow-xl backdrop-blur"
      style={{ left: x, top: `calc(${y} - 10px)`, translateX: "-50%", translateY: "-100%" }}
    >
      {children}
    </motion.div>
  );
}

export function F1Dots({ letters, f1, support }: { letters: string[]; f1: number[]; support: number[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const [hover, setHover] = useState<number | null>(null);
  const W = 780, H = 240, pl = 36, pb = 24, pt = 12;
  const bw = (W - pl) / letters.length;
  const yMin = 0.8; // zoomed axis -> dot plot (position, not length, encodes value)
  const y = (v: number) => pt + (H - pt - pb) * (1 - (Math.max(v, yMin) - yMin) / (1 - yMin));
  const cx = (i: number) => pl + i * bw + bw / 2;
  return (
    <div className="-mx-1 overflow-x-auto px-1">
    <div ref={ref} className="relative min-w-[620px]">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Per-class F1 score dot plot">
        {[0.8, 0.85, 0.9, 0.95, 1].map((t) => (
          <g key={t}>
            <line x1={pl} x2={W} y1={y(t)} y2={y(t)} stroke={GRID} />
            <text x={pl - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill={AXIS}>{t.toFixed(2)}</text>
          </g>
        ))}
        {letters.map((L, i) => (
          <g key={L} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ cursor: "default" }}>
            <rect x={pl + i * bw} y={pt} width={bw} height={H - pt - pb} fill={hover === i ? "rgba(255,255,255,0.04)" : "transparent"} rx="6" />
            <line x1={cx(i)} x2={cx(i)} y1={pt} y2={H - pb} stroke={GRID} strokeDasharray="2 3" />
            <motion.circle
              cx={cx(i)}
              r={hover === i ? 7.5 : 5.5}
              fill={BAR}
              stroke="#0b0b14"
              strokeWidth="2"
              initial={{ cy: H - pb, opacity: 0 }}
              animate={inView ? { cy: y(f1[i]), opacity: 1 } : {}}
              transition={{ ...springs.bouncy, delay: i * 0.025 }}
              style={{ filter: hover === i ? "drop-shadow(0 0 8px rgba(51,140,237,0.9))" : undefined }}
            />
            <text x={cx(i)} y={H - 8} textAnchor="middle" fontSize="11" fill={hover === i ? "#fff" : AXIS} fontFamily="monospace">{L}</text>
          </g>
        ))}
      </svg>
      <AnimatePresence>
        {hover !== null && (
          <Tip key={hover} x={`${(cx(hover) / W) * 100}%`} y={`${(y(f1[hover]) / H) * 100}%`}>
            <b className="font-mono">{letters[hover]}</b> · F1 {f1[hover].toFixed(3)} · n={support[hover]}
          </Tip>
        )}
      </AnimatePresence>
    </div>
    </div>
  );
}

export function ConfusionMatrix({ letters, cm }: { letters: string[]; cm: number[][] }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const [hover, setHover] = useState<[number, number] | null>(null);
  const rowSums = cm.map((r) => r.reduce((a, b) => a + b, 0) || 1);
  const hv = hover ? cm[hover[0]][hover[1]] : 0;
  return (
    <div>
      <div className="mb-3 h-6 text-xs text-zinc-400" aria-live="polite">
        {hover ? (
          <span>
            true <b className="text-white">{letters[hover[0]]}</b> → predicted <b className="text-white">{letters[hover[1]]}</b>: {hv} sample{hv === 1 ? "" : "s"} (
            {((hv / rowSums[hover[0]]) * 100).toFixed(0)}% of {letters[hover[0]]})
            {hover[0] !== hover[1] && hv > 0 && <span className="ml-1 text-pink-300">· confusion</span>}
          </span>
        ) : (
          <span>Hover a cell. The diagonal is correct predictions; everything else is a mix-up.</span>
        )}
      </div>
      <div className="overflow-x-auto">
        <div ref={ref} className="grid w-full min-w-[440px] gap-[2px]" style={{ gridTemplateColumns: `20px repeat(${letters.length}, minmax(0,1fr))` }} onMouseLeave={() => setHover(null)}>
          <div />
          {letters.map((L, j) => (
            <div key={L} className={`text-center font-mono text-[10px] ${hover && hover[1] === j ? "text-white" : "text-zinc-500"}`}>{L}</div>
          ))}
          {cm.map((row, i) => (
            <div key={i} className="contents">
              <div className={`flex items-center font-mono text-[10px] ${hover && hover[0] === i ? "text-white" : "text-zinc-500"}`}>{letters[i]}</div>
              {row.map((v, j) => {
                const t = v / rowSums[i];
                const on = hover && hover[0] === i && hover[1] === j;
                const cross = hover && (hover[0] === i || hover[1] === j);
                return (
                  // 676 cells: plain divs + CSS (compositor-only transform/opacity) keep scrolling at 60fps
                  <div
                    key={j}
                    onMouseEnter={() => setHover([i, j])}
                    className={`cm-cell relative flex aspect-square items-center justify-center rounded-[4px] font-mono text-[9px] ${inView ? "cm-in" : "opacity-0"} ${on ? "z-10 scale-[1.35] ring-2 ring-white" : ""}`}
                    style={{
                      background: v ? rampAt(t) : cross ? "rgba(255,255,255,0.07)" : "rgba(255,255,255,0.03)",
                      color: t > 0.6 ? "#0b0b14" : "#e5e5e5",
                      boxShadow: v && i !== j ? "0 0 10px rgba(236,72,153,0.55)" : undefined,
                      animationDelay: `${(i + j) * 12}ms`,
                    }}
                    title={`true ${letters[i]} → predicted ${letters[j]}: ${v}`}
                  >
                    {v ? v : ""}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function LineChart({
  data, label, kind, color = BAR, yDomain,
}: { data: { x: number; y: number }[]; label: string; kind: "fixed2" | "pct"; color?: string; yDomain?: [number, number] }) {
  const format = (v: number) => (kind === "pct" ? `${(v * 100).toFixed(0)}%` : v.toFixed(2));
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const [hover, setHover] = useState<number | null>(null);
  const W = 380, H = 180, pl = 40, pb = 22, pt = 10, pr = 8;
  const xs = data.map((d) => d.x), ys = data.map((d) => d.y);
  const [y0, y1] = yDomain ?? [Math.min(...ys), Math.max(...ys)];
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const px = (v: number) => pl + ((v - x0) / (x1 - x0)) * (W - pl - pr);
  const py = (v: number) => pt + (1 - (v - y0) / (y1 - y0)) * (H - pt - pb);
  const d = data.map((p, i) => `${i ? "L" : "M"}${px(p.x).toFixed(1)},${py(p.y).toFixed(1)}`).join("");
  const area = `${d}L${px(x1)},${H - pb}L${px(x0)},${H - pb}Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => y0 + t * (y1 - y0));
  const gid = `area-${label.length}-${color.slice(1)}`;
  return (
    <div ref={ref}>
      <p className="mb-1 text-xs text-zinc-400">{label}</p>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full"
          role="img"
          aria-label={label}
          onMouseMove={(e) => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
            const vx = ((e.clientX - r.left) / r.width) * W;
            const xv = x0 + ((vx - pl) / (W - pl - pr)) * (x1 - x0);
            let best = 0;
            for (let i = 1; i < data.length; i++) if (Math.abs(data[i].x - xv) < Math.abs(data[best].x - xv)) best = i;
            setHover(best);
          }}
          onMouseLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity="0.28" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pl} x2={W - pr} y1={py(t)} y2={py(t)} stroke={GRID} />
              <text x={pl - 6} y={py(t) + 3} textAnchor="end" fontSize="9" fill={AXIS}>{format(t)}</text>
            </g>
          ))}
          {[x0, Math.round((x0 + x1) / 2), x1].map((t, i) => (
            <text key={t} x={px(t)} y={H - 6} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"} fontSize="9" fill={AXIS}>epoch {t}</text>
          ))}
          <motion.path d={area} fill={`url(#${gid})`} initial={{ opacity: 0 }} animate={inView ? { opacity: 1 } : {}} transition={{ delay: 0.9, duration: 0.6 }} />
          <motion.path
            d={d}
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinejoin="round"
            initial={{ pathLength: 0 }}
            animate={inView ? { pathLength: 1 } : {}}
            transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
          />
          {hover !== null && (
            <>
              <line x1={px(data[hover].x)} x2={px(data[hover].x)} y1={pt} y2={H - pb} stroke="rgba(255,255,255,0.25)" />
              <circle cx={px(data[hover].x)} cy={py(data[hover].y)} r="4.5" fill={color} stroke="#0b0b14" strokeWidth="2" />
            </>
          )}
        </svg>
        <AnimatePresence>
          {hover !== null && (
            <Tip key="tip" x={`${(px(data[hover].x) / W) * 100}%`} y={`${(py(data[hover].y) / H) * 100}%`}>
              epoch {data[hover].x} · {format(data[hover].y)}
            </Tip>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function HBars({ rows }: { rows: { label: string; value: number; highlight?: boolean }[] }) {
  const ref = useRef<HTMLUListElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  return (
    <ul ref={ref} className="space-y-3.5">
      {rows.map((r, i) => (
        <li key={r.label} className="text-sm">
          <div className="mb-1.5 flex justify-between gap-3">
            <span className={r.highlight ? "font-medium text-white" : "text-zinc-400"}>{r.label}</span>
            <span className="font-mono tabular-nums text-zinc-200">{(r.value * 100).toFixed(1)}%</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.05]">
            <motion.div
              className="h-full rounded-full"
              style={{
                background: r.highlight ? `linear-gradient(90deg, #1b64be, ${BAR})` : "#5d6170",
                boxShadow: r.highlight ? "0 0 12px rgba(51,140,237,0.55)" : undefined,
              }}
              initial={{ width: 0 }}
              animate={inView ? { width: `${r.value * 100}%` } : {}}
              transition={{ ...springs.wobble, delay: 0.1 + i * 0.08 }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
