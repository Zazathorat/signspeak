"use client";

import { motion, type HTMLMotionProps } from "motion/react";
import { cn, springs } from "@/lib/utils";

/** Glassmorphism card that springs into view and lifts slightly on hover. */
export function Card({
  className,
  lift = true,
  delay = 0,
  children,
  ...props
}: HTMLMotionProps<"section"> & { lift?: boolean; delay?: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 28, scale: 0.98 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: "-60px" }}
      whileHover={lift ? { y: -4 } : undefined}
      transition={{ ...springs.soft, delay }}
      className={cn(
        "glass relative min-w-0 rounded-3xl p-5 sm:p-6",
        lift && "transition-shadow duration-300 hover:shadow-[0_20px_60px_-20px_rgba(139,92,246,0.45)]",
        className,
      )}
      {...props}
    >
      {children}
    </motion.section>
  );
}

export function CardTitle({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <header className="mb-4">
      <h2 className="font-display text-lg font-semibold tracking-tight">{children}</h2>
      {sub && <p className="mt-1 text-sm leading-relaxed text-zinc-400">{sub}</p>}
    </header>
  );
}
