"use client";

import { motion } from "motion/react";
import { springs } from "@/lib/utils";

export function FadeIn({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...springs.soft, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
