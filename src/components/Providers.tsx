"use client";

import { MotionConfig } from "motion/react";
import { Toaster } from "sonner";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      {children}
      <Toaster
        theme="dark"
        position="top-center"
        offset={76}
        toastOptions={{
          className: "!rounded-2xl !border !border-white/10 !bg-zinc-900/80 !text-zinc-100 !backdrop-blur-xl !shadow-2xl",
        }}
      />
    </MotionConfig>
  );
}
