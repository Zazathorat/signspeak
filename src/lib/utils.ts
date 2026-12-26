import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Shared spring presets so every interaction feels like the same physical system. */
export const springs = {
  bouncy: { type: "spring", stiffness: 520, damping: 22, mass: 0.7 },
  snappy: { type: "spring", stiffness: 420, damping: 30 },
  soft: { type: "spring", stiffness: 160, damping: 22 },
  wobble: { type: "spring", stiffness: 260, damping: 12, mass: 0.6 },
} as const;
