"use client";

import { useState } from "react";

const BAR = "#338ced";
const GRID = "rgba(255,255,255,0.07)";
const AXIS = "#9c9c9c";
// sequential blue ramp (dark surface): near-zero recedes, high values are bright
const RAMP = ["#0e3d7e", "#0f4a96", "#1757ac", "#1b64be", "#2370cd", "#257de0", "#338ced", "#519ced", "#6aabf1", "#84b9f3", "#9dc8f7"];
const rampAt = (t: number) => RAMP[Math.min(RAMP.length - 1, Math.max(0, Math.round(t * (RAMP.length - 1))))];

function Tip({ x, y, children }: { x: string; y: string; children: React.ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-white/10 bg-zinc-900/95 px-2.5 py-1.5 text-xs text-zinc-100 shadow-xl"
      style={{ left: x, top: `calc(${y} - 8px)` }}
    >
      {children}
    </div>
  );
}

export function F1Bars({ letters, f1, support }: { letters: string[]; f1: number[]; support: number[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 780, H = 240, pl = 36, pb = 24, pt = 10;
  const bw = (W - pl) / letters.length;
  const yMin = 0.8; // axis starts at 0.8 so differences are visible; stated in the caption
  const y = (v: number) => pt + (H - pt - pb) * (1 - (Math.max(v, yMin) - yMin) / (1 - yMin));
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Per-class F1 score dot plot">
        {[0.8, 0.85, 0.9, 0.95, 1].map((t) => (
          <g key={t}>
            <line x1={pl} x2={W} y1={y(t)} y2={y(t)} stroke={GRID} />
            <text x={pl - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill={AXIS}>{t.toFixed(2)}</text>
          </g>
        ))}
        {letters.map((L, i) => {
          const x = pl + i * bw + 2;
          const top = y(f1[i]);
          return (
            <g key={L} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={pl + i * bw} y={pt} width={bw} height={H - pt - pb} fill="transparent" />
              {/* dot plot, not bars: the axis is zoomed to 0.80-1.00, so length must not encode value */}
              <line x1={x + bw / 2 - 2} x2={x + bw / 2 - 2} y1={pt} y2={H - pb} stroke={GRID} strokeDasharray="2 3" />
              <circle
                cx={x + bw / 2 - 2}
                cy={top}
                r={hover === i ? 7 : 5.5}
                fill={BAR}
                stroke="#0b0b10"
                strokeWidth="2"
              />
              <text x={pl + i * bw + bw / 2} y={H - 8} textAnchor="middle" fontSize="11" fill={AXIS} fontFamily="monospace">{L}</text>
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <Tip x={`${((pl + hover * bw + bw / 2) / W) * 100}%`} y={`${(y(f1[hover]) / H) * 100}%`}>
          <b className="font-mono">{letters[hover]}</b> · F1 {f1[hover].toFixed(3)} · n={support[hover]}
        </Tip>
      )}
    </div>
  );
}

export function ConfusionMatrix({ letters, cm }: { letters: string[]; cm: number[][] }) {
  const [hover, setHover] = useState<[number, number] | null>(null);
  const rowSums = cm.map((r) => r.reduce((a, b) => a + b, 0) || 1);
  return (
    <div className="overflow-x-auto">
      <div className="grid w-full min-w-[520px] gap-[2px]" style={{ gridTemplateColumns: `20px repeat(${letters.length}, minmax(0,1fr))` }}>
        <div />
        {letters.map((L) => (
          <div key={L} className="text-center font-mono text-[10px] text-zinc-500">{L}</div>
        ))}
        {cm.map((row, i) => (
          <div key={i} className="contents">
            <div className="flex items-center font-mono text-[10px] text-zinc-500">{letters[i]}</div>
            {row.map((v, j) => {
              const t = v / rowSums[i];
              const on = hover && hover[0] === i && hover[1] === j;
              return (
                <div
                  key={j}
                  onMouseEnter={() => setHover([i, j])}
                  onMouseLeave={() => setHover(null)}
                  className={`relative flex aspect-square items-center justify-center rounded-[3px] font-mono text-[9px] ${on ? "ring-2 ring-white" : ""}`}
                  style={{ background: v ? rampAt(t) : "rgba(255,255,255,0.03)", color: t > 0.6 ? "#0b0b10" : "#e5e5e5" }}
                  title={`true ${letters[i]} → predicted ${letters[j]}: ${v} (${(t * 100).toFixed(0)}% of row)`}
                >
                  {v ? v : ""}
                  {on && (
                    <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-md border border-white/10 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-100">
                      true <b>{letters[i]}</b> → predicted <b>{letters[j]}</b>: {v} ({(t * 100).toFixed(0)}%)
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export function LineChart({
  data, label, kind, color = BAR, yDomain,
}: { data: { x: number; y: number }[]; label: string; kind: "fixed2" | "pct"; color?: string; yDomain?: [number, number] }) {
  const format = (v: number) => (kind === "pct" ? `${(v * 100).toFixed(0)}%` : v.toFixed(2));
  const [hover, setHover] = useState<number | null>(null);
  const W = 380, H = 180, pl = 40, pb = 22, pt = 10, pr = 8;
  const xs = data.map((d) => d.x), ys = data.map((d) => d.y);
  const [y0, y1] = yDomain ?? [Math.min(...ys), Math.max(...ys)];
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const px = (v: number) => pl + ((v - x0) / (x1 - x0)) * (W - pl - pr);
  const py = (v: number) => pt + (1 - (v - y0) / (y1 - y0)) * (H - pt - pb);
  const d = data.map((p, i) => `${i ? "L" : "M"}${px(p.x).toFixed(1)},${py(p.y).toFixed(1)}`).join("");
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => y0 + t * (y1 - y0));
  return (
    <div>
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
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pl} x2={W - pr} y1={py(t)} y2={py(t)} stroke={GRID} />
            <text x={pl - 6} y={py(t) + 3} textAnchor="end" fontSize="9" fill={AXIS}>{format(t)}</text>
          </g>
        ))}
        {[x0, Math.round((x0 + x1) / 2), x1].map((t, i) => (
          <text key={t} x={px(t)} y={H - 6} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"} fontSize="9" fill={AXIS}>epoch {t}</text>
        ))}
        <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
        {hover !== null && (
          <>
            <line x1={px(data[hover].x)} x2={px(data[hover].x)} y1={pt} y2={H - pb} stroke="rgba(255,255,255,0.25)" />
            <circle cx={px(data[hover].x)} cy={py(data[hover].y)} r="4.5" fill={color} stroke="#0b0b10" strokeWidth="2" />
          </>
        )}
      </svg>
      {hover !== null && (
        <Tip x={`${(px(data[hover].x) / W) * 100}%`} y={`${(py(data[hover].y) / H) * 100}%`}>
          epoch {data[hover].x} · {format(data[hover].y)}
        </Tip>
      )}
      </div>
    </div>
  );
}

export function HBars({ rows }: { rows: { label: string; value: number; highlight?: boolean }[] }) {
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} className="text-sm">
          <div className="mb-1 flex justify-between">
            <span className={r.highlight ? "font-semibold text-white" : "text-zinc-400"}>{r.label}</span>
            <span className="font-mono text-zinc-200">{(r.value * 100).toFixed(1)}%</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/5">
            <div className="h-full rounded-full" style={{ width: `${r.value * 100}%`, background: r.highlight ? BAR : "#5d6170" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
