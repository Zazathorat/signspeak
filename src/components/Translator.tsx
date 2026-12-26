"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { HandLandmarker, NormalizedLandmark } from "@mediapipe/tasks-vision";
import { classify, loadClassifier, topK } from "@/lib/classifier";
import { HAND_CONNECTIONS, activeDelegate, loadHandLandmarker } from "@/lib/handTracker";
import { LETTERS, normalizeLandmarks } from "@/lib/normalize";
import { LetterSmoother } from "@/lib/smoother";
import { canSpeak, speak } from "@/lib/speech";

type Mode = "live" | "spell";
type Status = "idle" | "loading" | "ready" | "error";
type Pred = { letter: string | null; confidence: number; progress: number; top: { letter: string; p: number }[] };
type Box = { left: number; top: number; width: number; height: number } | null;

const SAMPLES = ["A", "B", "H", "I", "L", "V", "W", "Y"];
const EMPTY_PRED: Pred = { letter: null, confidence: 0, progress: 0, top: [] };
const noopSubscribe = () => () => {};

function drawHand(ctx: CanvasRenderingContext2D, lm: NormalizedLandmark[], w: number, h: number) {
  ctx.lineWidth = Math.max(2, w / 320);
  ctx.strokeStyle = "rgba(167,139,250,0.9)";
  ctx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    ctx.moveTo(lm[a].x * w, lm[a].y * h);
    ctx.lineTo(lm[b].x * w, lm[b].y * h);
  }
  ctx.stroke();
  for (let i = 0; i < lm.length; i++) {
    ctx.beginPath();
    ctx.fillStyle = [4, 8, 12, 16, 20].includes(i) ? "#34d399" : "#e9d5ff";
    ctx.arc(lm[i].x * w, lm[i].y * h, Math.max(3, w / 200), 0, Math.PI * 2);
    ctx.fill();
  }
}

function bbox(lm: NormalizedLandmark[], mirrored: boolean): Box {
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
  for (const p of lm) {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
  }
  const pad = 0.03;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(1, x1 + pad); y1 = Math.min(1, y1 + pad);
  const left = mirrored ? 1 - x1 : x0;
  return { left: left * 100, top: y0 * 100, width: (x1 - x0) * 100, height: (y1 - y0) * 100 };
}

export default function Translator() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const rafRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);
  const smootherRef = useRef(new LetterSmoother());
  const modeRef = useRef<Mode>("spell");
  const autoSpeakRef = useRef(true);
  const textRef = useRef("");
  const statsRef = useRef({ frames: 0, t0: 0, det: 0, cls: 0, n: 0 });

  const [mode, setMode] = useState<Mode>("spell");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [camOn, setCamOn] = useState(false);
  const [sample, setSample] = useState<string | null>(null);
  const [pred, setPred] = useState<Pred>(EMPTY_PRED);
  const [box, setBox] = useState<Box>(null);
  const [text, setText] = useState("");
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [doubles, setDoubles] = useState(true);
  const [hud, setHud] = useState({ fps: 0, det: 0, cls: 0, delegate: "" });
  const [flash, setFlash] = useState<string | null>(null);
  const ttsAvailable = useSyncExternalStore(noopSubscribe, canSpeak, () => false);

  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { autoSpeakRef.current = autoSpeak; }, [autoSpeak]);
  useEffect(() => { smootherRef.current.opts.repeatMs = doubles ? 1600 : 0; }, [doubles]);

  const setTextBoth = useCallback((next: string) => {
    textRef.current = next;
    setText(next);
  }, []);

  const typeChar = useCallback((ch: string) => {
    const cur = textRef.current;
    if (ch === " ") {
      if (!cur || cur.endsWith(" ")) return;
      const words = cur.trim().split(/\s+/);
      if (autoSpeakRef.current) speak(words[words.length - 1]);
    }
    setTextBoth(cur + ch);
    setFlash(ch === " " ? "␣" : ch);
    window.setTimeout(() => setFlash(null), 350);
  }, [setTextBoth]);

  const warmUp = useCallback(async () => {
    setStatus("loading");
    setError(null);
    try {
      await Promise.all([loadClassifier(), loadHandLandmarker("VIDEO")]);
      setStatus("ready");
      return true;
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : String(e));
      return false;
    }
  }, []);

  const loop = useCallback(async (landmarker: HandLandmarker) => {
    const session = await loadClassifier();
    let lastVideoTime = -1;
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
          drawHand(ctx, lm, w, h);
          probs = await classify(session, normalizeLandmarks(lm, w / h));
          setBox(bbox(lm, true));
        } else setBox(null);
        const t2 = performance.now();
        const s = smootherRef.current.update(probs, t2);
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
      setError(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "Camera permission was denied. Allow camera access in your browser, or try a sample photo below."
          : `Could not open a camera (${e instanceof Error ? e.message : String(e)}). Try a sample photo below.`,
      );
    }
  }, [loop, warmUp]);

  const runSample = useCallback(async (letter: string) => {
    if (camOn) stopCamera();
    setSample(letter);
    setStatus((s) => (s === "ready" ? s : "loading"));
    try {
      const [session, landmarker] = await Promise.all([loadClassifier(), loadHandLandmarker("IMAGE")]);
      setStatus("ready");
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
        return;
      }
      drawHand(ctx, lm, canvas.width, canvas.height);
      const probs = await classify(session, normalizeLandmarks(lm, img.naturalWidth / img.naturalHeight));
      const t2 = performance.now();
      const top = topK(probs, 3).map(({ index, p }) => ({ letter: LETTERS[index], p }));
      setBox(bbox(lm, false));
      setPred({ letter: top[0].letter, confidence: top[0].p, progress: 0, top });
      setHud({ fps: 0, det: +(t1 - t0).toFixed(1), cls: +(t2 - t1).toFixed(2), delegate: activeDelegate ?? "" });
      if (modeRef.current === "spell") typeChar(top[0].letter);
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [camOn, stopCamera, typeChar]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  // Deep link for demos/screenshots: /#demo=L runs that sample photo on load.
  useEffect(() => {
    const m = /^#demo=([A-Z])$/.exec(window.location.hash);
    if (m && SAMPLES.includes(m[1])) {
      const id = window.setTimeout(() => runSample(m[1]), 0);
      return () => window.clearTimeout(id);
    }
    // run once on mount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || modeRef.current !== "spell") return;
      if (e.key === "Backspace") { e.preventDefault(); setTextBoth(textRef.current.slice(0, -1)); }
      else if (e.key === " ") { e.preventDefault(); typeChar(" "); }
      else if (e.key === "Enter") { e.preventDefault(); speak(textRef.current); }
      else if (e.key === "Escape") setTextBoth("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setTextBoth, typeChar]);

  const confPct = Math.round(pred.confidence * 100);
  const ring = 2 * Math.PI * 26;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      {/* ---------------------------------------------------------------- stage */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-white/10 bg-white/5 p-1 text-sm" role="tablist">
            {(["spell", "live"] as Mode[]).map((m) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={`rounded-lg px-4 py-1.5 font-medium transition ${mode === m ? "bg-violet-500 text-white shadow" : "text-zinc-400 hover:text-white"}`}
              >
                {m === "spell" ? "Type by signing" : "Live letters"}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {camOn ? (
              <button onClick={stopCamera} className="rounded-xl border border-white/15 px-4 py-2 text-sm font-medium hover:bg-white/10">
                Stop camera
              </button>
            ) : (
              <button
                onClick={startCamera}
                disabled={status === "loading"}
                className="rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 py-2 text-sm font-semibold text-white shadow-lg shadow-violet-500/20 hover:brightness-110 disabled:opacity-60"
              >
                {status === "loading" ? "Loading models…" : "Start camera"}
              </button>
            )}
          </div>
        </div>

        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/80 shadow-2xl">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`absolute inset-0 h-full w-full -scale-x-100 object-cover ${camOn ? "" : "hidden"}`}
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={imgRef} alt={sample ? `Sample photo of the ASL letter ${sample}` : ""} className={`absolute inset-0 h-full w-full object-contain ${sample && !camOn ? "" : "hidden"}`} />
          <canvas
            ref={canvasRef}
            className={`pointer-events-none absolute inset-0 h-full w-full ${camOn ? "-scale-x-100 object-cover" : "object-contain"} ${camOn || sample ? "" : "hidden"}`}
          />
          {box && pred.letter && (camOn || !sample) && (
            <div
              className="pointer-events-none absolute rounded-xl border-2 border-violet-400/80 transition-all duration-75"
              style={{ left: `${box.left}%`, top: `${box.top}%`, width: `${box.width}%`, height: `${box.height}%` }}
            >
              <span className="absolute -top-9 left-0 rounded-lg bg-violet-500 px-2.5 py-1 font-mono text-sm font-bold text-white shadow">
                {pred.letter} · {confPct}%
              </span>
            </div>
          )}

          {!camOn && !sample && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="text-5xl">🤟</div>
              <p className="max-w-sm text-zinc-300">
                Start the camera and fingerspell ASL letters. Everything runs <b>in your browser</b>: no video leaves your device.
              </p>
              <p className="text-xs text-zinc-500">No webcam? Try one of the sample photos below.</p>
            </div>
          )}

          {flash && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="animate-ping-once font-mono text-8xl font-black text-white/90 drop-shadow-[0_0_30px_rgba(167,139,250,0.9)]">
                {flash}
              </span>
            </div>
          )}

          {(camOn || sample) && (
            <div className="absolute bottom-3 left-3 flex gap-2 font-mono text-[11px] text-zinc-300">
              {camOn && <span className="rounded-md bg-black/60 px-2 py-1">{hud.fps} fps</span>}
              <span className="rounded-md bg-black/60 px-2 py-1">hand {hud.det} ms</span>
              <span className="rounded-md bg-black/60 px-2 py-1">MLP {hud.cls} ms</span>
              {hud.delegate && <span className="rounded-md bg-black/60 px-2 py-1">{hud.delegate}</span>}
            </div>
          )}
        </div>

        {error && <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p>}

        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-zinc-500">Sample photos (from the Unlicense training set)</p>
          <div className="flex flex-wrap gap-2">
            {SAMPLES.map((L) => (
              <button
                key={L}
                onClick={() => runSample(L)}
                className={`group relative h-16 w-12 overflow-hidden rounded-lg border transition ${sample === L ? "border-violet-400 ring-2 ring-violet-400/40" : "border-white/10 hover:border-white/30"}`}
                aria-label={`Run the sample photo of letter ${L}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/samples/${L}.jpg`} alt="" className="h-full w-full object-cover opacity-80 group-hover:opacity-100" />
                <span className="absolute bottom-0 inset-x-0 bg-black/60 text-center font-mono text-xs">{L}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- side panel */}
      <aside className="flex flex-col gap-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex items-center gap-5">
            <div className="relative h-16 w-16 shrink-0">
              <svg viewBox="0 0 60 60" className="h-16 w-16 -rotate-90">
                <circle cx="30" cy="30" r="26" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" />
                <circle
                  cx="30" cy="30" r="26" fill="none" stroke="url(#g)" strokeWidth="4" strokeLinecap="round"
                  strokeDasharray={ring} strokeDashoffset={ring * (1 - (mode === "spell" ? pred.progress : pred.confidence))}
                />
                <defs>
                  <linearGradient id="g" x1="0" x2="1"><stop offset="0" stopColor="#8b5cf6" /><stop offset="1" stopColor="#d946ef" /></linearGradient>
                </defs>
              </svg>
              <span className="absolute inset-0 flex items-center justify-center font-mono text-3xl font-black">{pred.letter ?? "–"}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs uppercase tracking-wider text-zinc-500">Prediction</p>
              <p className="text-2xl font-semibold">{pred.letter ? `${confPct}% confident` : camOn ? "Show a hand" : "Waiting"}</p>
              <p className="text-xs text-zinc-500">{mode === "spell" ? "Hold a letter steady to type it" : "Raw letter stream, nothing typed"}</p>
            </div>
          </div>
          <ul className="mt-4 space-y-2">
            {(pred.top.length ? pred.top : [{ letter: "·", p: 0 }, { letter: "·", p: 0 }, { letter: "·", p: 0 }]).map((t, i) => (
              <li key={i} className="flex items-center gap-3 text-sm">
                <span className="w-4 font-mono font-bold">{t.letter}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
                  <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all duration-100" style={{ width: `${t.p * 100}%` }} />
                </div>
                <span className="w-10 text-right font-mono text-xs text-zinc-400">{Math.round(t.p * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>

        {mode === "spell" && (
          <div className="flex flex-1 flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs uppercase tracking-wider text-zinc-500">Your sentence</p>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} className="accent-violet-500" />
                speak each word
              </label>
            </div>
            <div className="min-h-28 flex-1 break-words rounded-xl bg-black/30 p-4 font-mono text-2xl leading-relaxed tracking-wide" aria-live="polite">
              {text}
              <span className="ml-0.5 inline-block h-7 w-0.5 translate-y-1 animate-pulse bg-violet-400" />
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2 text-sm">
              <button onClick={() => typeChar(" ")} className="rounded-lg border border-white/10 py-2 hover:bg-white/10" title="Space">Space</button>
              <button onClick={() => setTextBoth(text.slice(0, -1))} className="rounded-lg border border-white/10 py-2 hover:bg-white/10" title="Backspace">⌫</button>
              <button onClick={() => setTextBoth("")} className="rounded-lg border border-white/10 py-2 hover:bg-white/10" title="Esc">Clear</button>
              <button
                onClick={() => speak(text)}
                disabled={!ttsAvailable || !text.trim()}
                className="rounded-lg bg-violet-500 py-2 font-semibold text-white hover:brightness-110 disabled:opacity-40"
                title="Enter"
              >
                🔊 Speak
              </button>
            </div>
            <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
              <input type="checkbox" checked={doubles} onChange={(e) => setDoubles(e.target.checked)} className="accent-violet-500" />
              keep holding to repeat a letter (for words like HELLO)
            </label>
            <p className="mt-2 text-xs text-zinc-500">
              Drop your hand for ~1.3 s to add a space. Keys: <kbd>Space</kbd> <kbd>⌫</kbd> <kbd>Enter</kbd> speak <kbd>Esc</kbd> clear.
            </p>
          </div>
        )}

        {mode === "live" && (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-zinc-400">
            <p className="mb-2 font-medium text-zinc-200">Tips for best accuracy</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Keep your whole hand in frame, palm facing the camera.</li>
              <li>Either hand works: the model is trained mirror-invariant.</li>
              <li>J and Z are motion letters; the model reads their final handshape.</li>
              <li>Even lighting helps the hand tracker more than resolution does.</li>
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}
