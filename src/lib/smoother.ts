import { LETTERS } from "./normalize";

export type SmootherOptions = {
  /** EMA weight of the newest frame (0..1). */
  alpha: number;
  /** Smoothed confidence needed before a letter can be committed. */
  minConfidence: number;
  /** How long the same letter must be held before it is typed (ms). */
  holdMs: number;
  /** Keep holding this long after a commit to type the same letter again, e.g. "LL" (ms). 0 = off. */
  repeatMs: number;
  /** Hand absent this long after a letter -> insert a space (ms). 0 = off. */
  spaceMs: number;
};

export const DEFAULT_SMOOTHER: SmootherOptions = {
  alpha: 0.35,
  minConfidence: 0.6,
  holdMs: 650,
  repeatMs: 1600,
  spaceMs: 1300,
};

export type SmootherState = {
  letter: string | null;
  confidence: number;
  /** 0..1 progress towards the next commit (for the hold ring). */
  progress: number;
  /** Set on the frame where something is typed: a letter or " ". */
  commit: string | null;
  probs: Float32Array | null;
};

/**
 * Turns noisy per-frame probabilities into deliberate keystrokes:
 *  - exponential moving average over frames removes flicker
 *  - a letter is "typed" only after it is the stable top-1 for `holdMs`
 *  - debounce: the same letter is not typed twice unless the hand changes shape,
 *    leaves the frame, or is held for an extra `repeatMs` (for double letters)
 *  - removing the hand for `spaceMs` types a space
 */
export class LetterSmoother {
  opts: SmootherOptions;
  private ema: Float32Array | null = null;
  private candidate: number | null = null;
  private candidateSince = 0;
  private locked: number | null = null;
  private lockedAt = 0;
  private lastSeen = 0;
  private lastCommit: string | null = null;

  constructor(opts: Partial<SmootherOptions> = {}) {
    this.opts = { ...DEFAULT_SMOOTHER, ...opts };
  }

  reset() {
    this.ema = null;
    this.candidate = null;
    this.locked = null;
    this.lastCommit = null;
  }

  update(probs: Float32Array | null, now: number): SmootherState {
    const o = this.opts;
    if (!probs) {
      const absent = now - this.lastSeen;
      if (absent > 250) {
        this.ema = null;
        this.candidate = null;
        this.locked = null;
      }
      if (o.spaceMs > 0 && absent > o.spaceMs && this.lastCommit && this.lastCommit !== " ") {
        this.lastCommit = " ";
        return { letter: null, confidence: 0, progress: 0, commit: " ", probs: null };
      }
      return { letter: null, confidence: 0, progress: 0, commit: null, probs: null };
    }
    this.lastSeen = now;

    if (!this.ema) this.ema = Float32Array.from(probs);
    else for (let i = 0; i < probs.length; i++) this.ema[i] = o.alpha * probs[i] + (1 - o.alpha) * this.ema[i];

    let best = 0;
    for (let i = 1; i < this.ema.length; i++) if (this.ema[i] > this.ema[best]) best = i;
    const conf = this.ema[best];
    const letter = LETTERS[best];

    if (conf < o.minConfidence) {
      this.candidate = null;
      return { letter, confidence: conf, progress: 0, commit: null, probs: this.ema };
    }
    if (this.candidate !== best) {
      this.candidate = best;
      this.candidateSince = now;
      if (this.locked !== best) this.locked = null; // shape changed -> release the debounce lock
    }

    let progress: number;
    let commit: string | null = null;
    if (this.locked === best) {
      if (o.repeatMs > 0) {
        progress = Math.min(1, (now - this.lockedAt) / o.repeatMs);
        if (progress >= 1) commit = letter;
      } else progress = 1;
    } else {
      progress = Math.min(1, (now - this.candidateSince) / o.holdMs);
      if (progress >= 1) commit = letter;
    }
    if (commit) {
      this.locked = best;
      this.lockedAt = now;
      this.lastCommit = commit;
      progress = 0;
    }
    return { letter, confidence: conf, progress, commit, probs: this.ema };
  }
}
