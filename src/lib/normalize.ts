export const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export type Landmark = { x: number; y: number; z: number };

/**
 * 21 MediaPipe landmarks -> 63-d feature vector.
 * Must stay identical to `normalize()` in training/train.py:
 *   1. put x, y and z in the same units: multiply x and z by the frame aspect ratio (w/h)
 *   2. translate so the wrist (landmark 0) is the origin
 *   3. divide by the largest wrist->landmark distance in the xy plane
 */
export function normalizeLandmarks(lm: Landmark[], aspect: number): Float32Array {
  const out = new Float32Array(63);
  const wx = lm[0].x * aspect;
  const wy = lm[0].y;
  const wz = lm[0].z * aspect;
  let scale = 0;
  for (let i = 0; i < 21; i++) {
    const x = lm[i].x * aspect - wx;
    const y = lm[i].y - wy;
    const z = lm[i].z * aspect - wz;
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
    const d = Math.hypot(x, y);
    if (d > scale) scale = d;
  }
  scale = Math.max(scale, 1e-6);
  for (let i = 0; i < 63; i++) out[i] /= scale;
  return out;
}
