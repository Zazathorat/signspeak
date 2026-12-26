"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { SITE } from "@/lib/site";
import { cn, springs } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Translator" },
  { href: "/metrics", label: "Model" },
];

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.11.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.68.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

export function NavLinks() {
  const path = usePathname();
  return (
    <div className="flex items-center gap-1 rounded-2xl border border-white/10 bg-white/[0.04] p-1 text-sm backdrop-blur-md">
      {LINKS.map((l) => {
        const active = path === l.href;
        return (
          <Link key={l.href} href={l.href} className={cn("relative rounded-xl px-3.5 py-1.5 transition-colors", active ? "text-white" : "text-zinc-400 hover:text-white")}>
            {active && (
              <motion.span
                layoutId="nav-pill"
                transition={springs.bouncy}
                className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-br from-violet-500/80 to-fuchsia-500/80 shadow-[0_4px_20px_-4px_rgba(192,38,211,0.6)]"
              />
            )}
            {l.label}
          </Link>
        );
      })}
      <a href={SITE.repo} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-zinc-400 transition-colors hover:text-white" aria-label="Source code on GitHub">
        <GitHubIcon />
        <span className="hidden sm:inline">GitHub</span>
      </a>
    </div>
  );
}

export function NavLinksFallback() {
  return (
    <div className="flex items-center gap-1 rounded-2xl border border-white/10 bg-white/[0.04] p-1 text-sm">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} className="rounded-xl px-3.5 py-1.5 text-zinc-400">{l.label}</Link>
      ))}
    </div>
  );
}
