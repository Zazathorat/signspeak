import type { InferenceSession } from "onnxruntime-web";

let sessionPromise: Promise<InferenceSession> | null = null;
let ortMod: typeof import("onnxruntime-web/wasm") | null = null;

/** Lazily loads onnxruntime-web (WASM backend) and the 215 KB SignSpeak MLP. */
export function loadClassifier(): Promise<InferenceSession> {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const ort = await import("onnxruntime-web/wasm");
      ortMod = ort;
      ort.env.wasm.wasmPaths = "/ort/";
      ort.env.wasm.numThreads = 1; // tiny model: threads add overhead and need cross-origin isolation
      return ort.InferenceSession.create("/model/signspeak_mlp.onnx", {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all",
      });
    })();
    sessionPromise.catch(() => {
      sessionPromise = null;
    });
  }
  return sessionPromise;
}

/** Runs one (or a batch of) 63-d feature vectors and returns softmax probabilities. */
export async function classify(session: InferenceSession, features: Float32Array, batch = 1): Promise<Float32Array> {
  if (!ortMod) throw new Error("classifier not loaded");
  const input = new ortMod.Tensor("float32", features, [batch, 63]);
  const out = await session.run({ landmarks: input });
  return out.probs.data as Float32Array;
}

export function topK(probs: ArrayLike<number>, k = 3): { index: number; p: number }[] {
  return Array.from(probs, (p, index) => ({ index, p }))
    .sort((a, b) => b.p - a.p)
    .slice(0, k);
}
