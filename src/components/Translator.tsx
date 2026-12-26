"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import type { HandLandmarker, NormalizedLandmark } from "@mediapipe/tasks-vision";
import { classify, loadClassifier, topK } from "@/lib/classifier";
import { HAND_CONNECTIONS, activeDelegate, loadHandLandmarker } from "@/lib/handTracker";
import { LETTERS, normalizeLandmarks } from "@/lib/normalize";
import { LetterSmoother } from "@/lib/smoother";
import { canSpeak, speak } from "@/lib/speech";
import { cn, springs } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import PredictionPanel, { type Pred } from "@/components/translator/PredictionPanel";
import SentenceTiles from "@/components/translator/SentenceTiles";

type Mode = "live" | "spell";
type Status = "idle" | "loading" | "ready" | "error";
type Box = { left: number; top: number; width: number; height: number } | null;

const SAMPLES = ["A", "B", "H", "I", "L", "V", "W", "Y"];
const EMPTY_PRED: Pred = { letter: null, confidence: 0, progress: 0, top: [] };
const noopSubscribe = () => () => {};
const TIPS = [4, 8, 12, 16, 20];

function drawHand(ctx: CanvasRenderingContext2D, lm: NormalizedLandmark[], w: number, h: number, conf: number) {
  const lw = Math.max(2.5, w / 260);
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#a78bfa");
  grad.addColorStop(1, "#f472b6");
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // glow pass
  ctx.shadowColor = conf > 0.8 ? "rgba(52,211,153,0.9)" : "rgba(217,70,239,0.9)";
  ctx.shadowBlur = 18;
  ctx.strokeStyle = grad;
  ctx.lineWidth = lw;
  ctx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    ctx.moveTo(lm[a].x * w, lm[a].y * h);
    ctx.lineTo(lm[b].x * w, lm[b].y * h);
  }
  ctx.stroke();
  for (let i = 0; i < lm.length; i++) {
    const tip = TIPS.includes(i);
    ctx.beginPath();
    ctx.shadowBlur = tip ? 22 : 10;
    ctx.fillStyle = tip ? (conf > 0.8 ? "#6ee7b7" : "#f0abfc") : "#f5f3ff";
    ctx.arc(lm[i].x * w, lm[i].y * h, (tip ? 1.9 : 1.2) * Math.max(2.5, w / 220), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function bbox(lm: NormalizedLandmark[], mirrored: boolean): Box {
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
  for (const p of lm) {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
  }
  const pad = 0.035;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(1, x1 + pad); y1 = Math.min(1, y1 + pad);
  const left = mirrored ? 1 - x1 : x0;
  return { left: left * 100, top: y0 * 100, width: (x1 - x0) * 100, height: (y1 - y0) * 100 };
}

async function burst(origin?: { x: number; y: number }, big = false) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const confetti = (await import("canvas-confetti")).default;
  confetti({
    particleCount: big ? 120 : 40,
    spread: big ? 100 : 60,
    startVelocity: big ? 45 : 28,
    scalar: big ? 1 : 0.8,
    ticks: 140,
    origin: origin ?? { x: 0.75, y: 0.6 },
    colors: ["#a78bfa", "#f0abfc", "#f472b6", "#6ee7b7", "#ffffff"],
    disableForReducedMotion: true,
  });
}

export default function Translator() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const sentenceRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);
  const smootherRef = useRef(new LetterSmoother());
  const modeRef = useRef<Mode>("spell");
  const autoSpeakRef = useRef(true);
  const textRef = useRef("");
  const wordsDoneRef = useRef(0);
  const statsRef = useRef({ frames: 0, t0: 0, det: 0, cls: 0, n: 0 });

  const [mode, setMode] = useState<Mode>("spell");
  const [status, setStatus] = useState<Status>("idle");
  const [loadStep, setLoadStep] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [camOn, setCamOn] = useState(false);
  const [sample, setSample] = useState<string | null>(null);
  const [pred, setPred] = useState<Pred>(EMPTY_PRED);
  const [box, setBox] = useState<Box>(null);
  const [text, setText] = useState("");
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [doubles, setDoubles] = useState(true);
  const [hud, setHud] = useState({ fps: 0, det: 0, cls: 0, delegate: "" });
  const [flash, setFlash] = useState<{ ch: string; id: number } | null>(null);
  const ttsAvailable = useSyncExternalStore(noopSubscribe, canSpeak, () => false);

  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { autoSpeakRef.current = autoSpeak; }, [autoSpeak]);
  useEffect(() => { smootherRef.current.opts.repeatMs = doubles ? 1600 : 0; }, [doubles]);

  const setTextBoth = useCallback((next: string) => {
    textRef.current = next;
    setText(next);
  }, []);

  const sentenceOrigin = () => {
    const r = sentenceRef.current?.getBoundingClientRect();
    return r ? { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight } : undefined;
  };

  const typeChar = useCallback((ch: string) => {
    const cur = textRef.current;
    if (ch === " ") {
      if (!cur || cur.endsWith(" ")) return;
      const words = cur.trim().split(/\s+/);
      const last = words[words.length - 1];
      if (autoSpeakRef.current) speak(last);
      if (last.length >= 2) {
        wordsDoneRef.current++;
        const first = wordsDoneRef.current === 1;
        burst(sentenceOrigin(), first);
        if (first) toast.success(`First word: “${last.toLowerCase()}”`, { description: "Keep going, you're fingerspelling!" });
      }
    }
    setTextBoth(cur + ch);
    setFlash({ ch: ch === " " ? "␣" : ch, id: performance.now() });
  }, [setTextBoth]);

  const warmUp = useCallback(async (imageMode = false) => {
    setStatus((s) => (s === "ready" ? s : "loading"));
    setError(null);
    const t0 = performance.now();
    try {
      setLoadStep("Loading the 215 KB SignSpeak model…");
      const cls = loadClassifier();
      setLoadStep("Loading the MediaPipe hand tracker…");
      await Promise.all([cls, loadHandLandmarker(imageMode ? "IMAGE" : "VIDEO")]);
      const ms = Math.round(performance.now() - t0);
      setStatus((s) => {
        if (s !== "ready" && ms > 50) toast.success("Models ready", { description: `Hand tracker + classifier loaded in ${ms} ms, on-device.` });
        return "ready";
      });
      return true;
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : String(e));
      toast.error("Could not load the models", { description: "Check your connection and try again." });
      return false;
    } finally {
      setLoadStep("");
    }
  }, []);

  const loop = useCallback(async (landmarker: HandLandmarker) => {
    const session = await loadClassifier();
    let lastVideoTime = -1;
    let lastConf = 0;
    const tick = async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || !streamRef.current) return;
      if (video.readyState >= 2 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const w = video.videoWidth, h = video.videoHeight;
        if (canvas.width !== w) { canvas.width = w; canvas.height = h; }
        const ctx = canvas.getContext("2d")!;
        const t0 = performance.now();
        const res = landmarker.detectForVideo(video, t0);
        const t1 = performance.now();
        ctx.clearRect(0, 0, w, h);
        let probs: Float32Array | null = null;
        const lm = res.landmarks[0];
        if (lm) {
          drawHand(ctx, lm, w, h, lastConf);
          probs = await classify(session, normalizeLandmarks(lm, w / h));
          setBox(bbox(lm, true));
        } else setBox(null);
        const t2 = performance.now();
        const s = smootherRef.current.update(probs, t2);
        lastConf = s.confidence;
        if (s.commit && modeRef.current === "spell") typeChar(s.commit);
        setPred({
          letter: s.letter,
          confidence: s.confidence,
          progress: modeRef.current === "spell" ? s.progress : 0,
          top: s.probs ? topK(s.probs, 3).map(({ index, p }) => ({ letter: LETTERS[index], p })) : [],
        });
        const st = statsRef.current;
        st.frames++; st.det += t1 - t0; st.cls += lm ? t2 - t1 : 0; st.n += lm ? 1 : 0;
        if (t2 - st.t0 > 1000) {
          setHud({
            fps: Math.round((st.frames * 1000) / (t2 - st.t0)),
            det: +(st.det / st.frames).toFixed(1),
            cls: st.n ? +(st.cls / st.n).toFixed(2) : 0,
            delegate: activeDelegate ?? "",
          });
          statsRef.current = { frames: 0, t0: t2, det: 0, cls: 0, n: 0 };
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    statsRef.current.t0 = performance.now();
    rafRef.current = requestAnimationFrame(tick);
  }, [typeChar]);

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamOn(false);
    setBox(null);
    setPred(EMPTY_PRED);
    const c = canvasRef.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
  }, []);

  const startCamera = useCallback(async () => {
    setSample(null);
    if (!(await warmUp())) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      const v = videoRef.current!;
      v.srcObject = stream;
      await v.play();
      setCamOn(true);
      smootherRef.current.reset();
      loop(await loadHandLandmarker("VIDEO"));
    } catch (e) {
      const denied = e instanceof DOMException && e.name === "NotAllowedError";
      const msg = denied
        ? "Camera permission was denied. Allow camera access in your browser settings, or try a sample photo below."
        : `Could not open a camera (${e instanceof Error ? e.message : String(e)}). Try a sample photo below.`;
      setError(msg);
      toast.error(denied ? "Camera blocked" : "No camera found", { description: "You can still try the sample photos." });
    }
  }, [loop, warmUp]);

  const runSample = useCallback(async (letter: string) => {
    if (streamRef.current) stopCamera();
    setSample(letter);
    if (!(await warmUp(true))) return;
    try {
      const [session, landmarker] = await Promise.all([loadClassifier(), loadHandLandmarker("IMAGE")]);
      const img = imgRef.current!;
      img.src = `/samples/${letter}.jpg`;
      await img.decode();
      const canvas = canvasRef.current!;
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d")!;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const t0 = performance.now();
      const res = landmarker.detect(img);
      const t1 = performance.now();
      const lm = res.landmarks[0];
      if (!lm) {
        setPred(EMPTY_PRED);
        setBox(null);
        toast("No hand found in that photo");
        return;
      }
      const probs = await classify(session, normalizeLandmarks(lm, img.naturalWidth / img.naturalHeight));
      const t2 = performance.now();
      const top = topK(probs, 3).map(({ index, p }) => ({ letter: LETTERS[index], p }));
      drawHand(ctx, lm, canvas.width, canvas.height, top[0].p);
      setBox(null);
      setPred({ letter: top[0].letter, confidence: top[0].p, progress: 1, top });
      setHud({ fps: 0, det: +(t1 - t0).toFixed(1), cls: +(t2 - t1).toFixed(2), delegate: activeDelegate ?? "" });
      if (modeRef.current === "spell") typeChar(top[0].letter);
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [stopCamera, typeChar, warmUp]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  // Deep link for demos/screenshots: /#demo=L runs one sample, /#demo=HI,Y runs a sequence (comma = space).
  useEffect(() => {
    const m = /^#demo=([A-Z,]+)$/.exec(window.location.hash);
    if (!m) return;
    const seq = m[1].split("");
    if (!seq.every((c) => c === "," || SAMPLES.includes(c))) return;
    let cancelled = false;
    (async () => {
      await new Promise((r) => setTimeout(r, 300));
      for (const c of seq) {
        if (cancelled) return;
        if (c === ",") typeChar(" ");
        else await runSample(c);
        await new Promise((r) => setTimeout(r, 900));
      }
    })();
    return () => { cancelled = true; };
    // run once on mount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON" || modeRef.current !== "spell") return;
      if (e.key === "Backspace") { e.preventDefault(); setTextBoth(textRef.current.slice(0, -1)); }
      else if (e.key === " ") { e.preventDefault(); typeChar(" "); }
      else if (e.key === "Enter") { e.preventDefault(); speak(textRef.current); }
      else if (e.key === "Escape") setTextBoth("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setTextBoth, typeChar]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text.trim());
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Clipboard is not available here");
    }
  };

  const loading = status === "loading";
  const hasHand = !!pred.letter && (camOn || !!sample);
  const glow = pred.confidence > 0.8 ? "rgba(52,211,153,0.55)" : "rgba(217,70,239,0.5)";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">Try it now</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">The translator</h2>
        </div>
        <div className="flex items-center gap-1 rounded-2xl border border-white/10 bg-white/[0.04] p-1 text-sm backdrop-blur-md" role="tablist" aria-label="Mode">
          {(["spell", "live"] as Mode[]).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn("relative rounded-xl px-4 py-2 font-medium transition-colors", mode === m ? "text-white" : "text-zinc-400 hover:text-white")}
            >
              {mode === m && (
                <motion.span layoutId="mode-pill" transition={springs.bouncy} className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow-[0_6px_20px_-6px_rgba(192,38,211,0.8)]" />
              )}
              {m === "spell" ? "✍️ Type by signing" : "⚡ Live letters"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* ------------------------------------------------------------ stage */}
        <section className="flex flex-col gap-4">
          <motion.div
            className="glass relative aspect-[4/3] w-full overflow-hidden rounded-3xl"
            animate={{ boxShadow: hasHand ? `0 0 0 1.5px ${glow}, 0 25px 80px -25px ${glow}` : "0 0 0 1px rgba(255,255,255,0.06), 0 25px 80px -40px rgba(0,0,0,0.8)" }}
            transition={{ duration: 0.4 }}
          >
            <video ref={videoRef} playsInline muted className={cn("absolute inset-0 h-full w-full -scale-x-100 object-cover", !camOn && "hidden")} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img ref={imgRef} alt={sample ? `Sample photo of the ASL letter ${sample}` : ""} className={cn("absolute inset-0 h-full w-full object-contain", !(sample && !camOn) && "hidden")} />
            <canvas ref={canvasRef} className={cn("pointer-events-none absolute inset-0 h-full w-full", camOn ? "-scale-x-100 object-cover" : "object-contain", !(camOn || sample) && "hidden")} />

            <AnimatePresence>
              {box && pred.letter && camOn && (
                <motion.div
                  key="box"
                  className="pointer-events-none absolute rounded-2xl border-2"
                  style={{ borderColor: glow, boxShadow: `0 0 30px ${glow}, inset 0 0 30px ${glow.replace(/0\.\d+\)/, "0.15)")}` }}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1, left: `${box.left}%`, top: `${box.top}%`, width: `${box.width}%`, height: `${box.height}%` }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ ...springs.snappy, opacity: { duration: 0.15 } }}
                >
                  <AnimatePresence mode="popLayout">
                    <motion.span
                      key={pred.letter}
                      initial={{ y: 10, scale: 0.5, opacity: 0 }}
                      animate={{ y: 0, scale: 1, opacity: 1 }}
                      exit={{ y: -10, scale: 0.5, opacity: 0 }}
                      transition={springs.bouncy}
                      className="absolute -top-11 left-0 flex items-center gap-1.5 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 px-3 py-1.5 font-display text-base font-bold text-white shadow-lg"
                    >
                      {pred.letter}
                      <span className="font-mono text-xs font-medium opacity-90">{Math.round(pred.confidence * 100)}%</span>
                    </motion.span>
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>

            {/* empty / loading / error states */}
            <AnimatePresence>
              {!camOn && !sample && (
                <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
                  {loading ? (
                    <div className="flex w-full max-w-xs flex-col items-center gap-3">
                      <Skeleton className="h-16 w-16 rounded-2xl" />
                      <Skeleton className="h-3 w-48" />
                      <Skeleton className="h-3 w-32" />
                      <p className="mt-2 text-sm text-zinc-400">{loadStep || "Warming up…"}</p>
                    </div>
                  ) : (
                    <>
                      <motion.div
                        animate={{ rotate: [0, 14, -8, 14, -4, 10, 0] }}
                        transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 1.2 }}
                        className="text-6xl"
                        style={{ originX: 0.7, originY: 0.7 }}
                      >
                        🤟
                      </motion.div>
                      <p className="max-w-sm text-zinc-300">
                        Start the camera and fingerspell ASL letters. Everything runs <b className="text-white">in your browser</b>: no video ever leaves your device.
                      </p>
                      <Button variant="primary" size="lg" onClick={startCamera}>Start camera</Button>
                      <p className="text-xs text-zinc-500">No webcam? Tap a sample photo below.</p>
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {flash && (
                <motion.div key={flash.id} className="pointer-events-none absolute inset-0 grid place-items-center" onAnimationComplete={() => setFlash(null)}>
                  <motion.span
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: [0.4, 1.15, 1.4], opacity: [0, 1, 0] }}
                    transition={{ duration: 0.5, times: [0, 0.35, 1] }}
                    className="font-display text-9xl font-extrabold text-white drop-shadow-[0_0_40px_rgba(217,70,239,0.9)]"
                  >
                    {flash.ch}
                  </motion.span>
                </motion.div>
              )}
            </AnimatePresence>

            {(camOn || sample) && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="absolute bottom-3 left-3 flex flex-wrap gap-1.5 font-mono text-[11px] text-zinc-200">
                {camOn && <span className="rounded-lg bg-black/55 px-2 py-1 backdrop-blur">{hud.fps} fps</span>}
                <span className="rounded-lg bg-black/55 px-2 py-1 backdrop-blur">hand {hud.det} ms</span>
                <span className="rounded-lg bg-black/55 px-2 py-1 backdrop-blur">MLP {hud.cls} ms</span>
                {hud.delegate && <span className="rounded-lg bg-black/55 px-2 py-1 backdrop-blur">{hud.delegate}</span>}
              </motion.div>
            )}
            {(camOn || sample) && (
              <div className="absolute right-3 top-3 flex gap-2">
                {camOn ? (
                  <Button size="sm" variant="glass" onClick={stopCamera} className="bg-black/40">■ Stop</Button>
                ) : (
                  <Button size="sm" variant="primary" onClick={startCamera}>● Use camera</Button>
                )}
              </div>
            )}
          </motion.div>

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8, height: 0 }}
                animate={{ opacity: 1, y: 0, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-start justify-between gap-3 overflow-hidden rounded-2xl border border-red-400/25 bg-red-500/10 px-4 py-3 text-sm text-red-100"
                role="alert"
              >
                <span>⚠️ {error}</span>
                <button onClick={() => setError(null)} className="text-red-200/70 hover:text-white" aria-label="Dismiss error">✕</button>
              </motion.div>
            )}
          </AnimatePresence>

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">Sample photos · tap to run the full pipeline</p>
            <motion.div
              className="flex flex-wrap gap-2"
              initial="hidden"
              whileInView="show"
              viewport={{ once: true }}
              variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }}
            >
              {SAMPLES.map((L) => (
                <motion.button
                  key={L}
                  variants={{ hidden: { opacity: 0, y: 12, scale: 0.8 }, show: { opacity: 1, y: 0, scale: 1, transition: springs.bouncy } }}
                  whileHover={{ y: -5, scale: 1.08, rotate: -2 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={(e) => { e.currentTarget.blur(); runSample(L); }}
                  className={cn(
                    "group relative h-20 w-14 overflow-hidden rounded-xl border transition-colors",
                    sample === L ? "border-fuchsia-400 shadow-[0_0_20px_-2px_rgba(217,70,239,0.7)]" : "border-white/10 hover:border-white/30",
                  )}
                  aria-label={`Run the sample photo of letter ${L}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/samples/${L}.jpg`} alt="" className="h-full w-full object-cover opacity-75 transition-opacity group-hover:opacity-100" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent pb-0.5 pt-3 text-center font-display text-sm font-bold">{L}</span>
                </motion.button>
              ))}
            </motion.div>
          </div>
        </section>

        {/* ------------------------------------------------------------ side panel */}
        <aside className="flex flex-col gap-4">
          <PredictionPanel pred={pred} mode={mode} active={camOn} loading={loading} />

          <AnimatePresence mode="wait" initial={false}>
            {mode === "spell" ? (
              <motion.div
                key="spell"
                initial={{ opacity: 0, y: 16, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.98 }}
                transition={springs.soft}
                className="glass flex flex-1 flex-col rounded-3xl p-5"
                ref={sentenceRef}
              >
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">Your sentence</p>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                    <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} className="accent-fuchsia-500" />
                    speak each word
                  </label>
                </div>
                <SentenceTiles text={text} placeholder="Letters you sign will appear here…" />
                <div className="mt-4 grid grid-cols-4 gap-2">
                  <Button size="sm" onClick={() => typeChar(" ")} title="Space">Space</Button>
                  <Button size="sm" onClick={() => setTextBoth(text.slice(0, -1))} title="Backspace" aria-label="Backspace">⌫</Button>
                  <Button size="sm" onClick={copy} disabled={!text.trim()} title="Copy">Copy</Button>
                  <Button size="sm" onClick={() => setTextBoth("")} disabled={!text} title="Clear (Esc)">Clear</Button>
                </div>
                <Button variant="primary" className="mt-2 w-full" onClick={() => speak(text)} disabled={!ttsAvailable || !text.trim()} title="Speak (Enter)">
                  🔊 Speak sentence
                </Button>
                <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                  <input type="checkbox" checked={doubles} onChange={(e) => setDoubles(e.target.checked)} className="accent-fuchsia-500" />
                  keep holding to repeat a letter (H-E-L-L-O)
                </label>
                <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                  Lower your hand for about 1.3 s to add a space. Keys: <kbd>Space</kbd> <kbd>⌫</kbd> <kbd>Enter</kbd> speak <kbd>Esc</kbd> clear
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="live"
                initial={{ opacity: 0, y: 16, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.98 }}
                transition={springs.soft}
                className="glass rounded-3xl p-5 text-sm text-zinc-400"
              >
                <p className="mb-3 font-display text-base font-semibold text-zinc-100">Tips for best accuracy</p>
                <ul className="space-y-2.5">
                  {[
                    ["🖐️", "Keep your whole hand in frame, palm toward the camera."],
                    ["🔁", "Either hand works: the model is trained mirror-invariant."],
                    ["〰️", "J and Z are motion letters; the model reads their final handshape."],
                    ["💡", "Even lighting helps the hand tracker more than resolution."],
                  ].map(([icon, tip], i) => (
                    <motion.li key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ ...springs.soft, delay: i * 0.06 }} className="flex gap-3">
                      <span>{icon}</span>
                      <span>{tip}</span>
                    </motion.li>
                  ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </aside>
      </div>
    </div>
  );
}
