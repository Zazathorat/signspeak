import type { HandLandmarker } from "@mediapipe/tasks-vision";

type Mode = "VIDEO" | "IMAGE";
const cache: Partial<Record<Mode, Promise<HandLandmarker>>> = {};
export let activeDelegate: "GPU" | "CPU" | null = null;

/** MediaPipe Hand Landmarker, self-hosted WASM + model, GPU delegate with CPU fallback. */
export function loadHandLandmarker(mode: Mode = "VIDEO"): Promise<HandLandmarker> {
  if (!cache[mode]) {
    cache[mode] = (async () => {
      const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
      const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
      const make = (delegate: "GPU" | "CPU") =>
        HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: "/model/hand_landmarker.task", delegate },
          runningMode: mode,
          numHands: 1,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      try {
        const lm = await make("GPU");
        activeDelegate = "GPU";
        return lm;
      } catch {
        activeDelegate = "CPU";
        return make("CPU");
      }
    })();
    cache[mode]!.catch(() => {
      delete cache[mode];
    });
  }
  return cache[mode]!;
}

/** MediaPipe hand skeleton (pairs of landmark indices). */
export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
