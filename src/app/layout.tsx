import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import Providers from "@/components/Providers";
import { NavLinks, NavLinksFallback } from "@/components/Nav";
import { SITE } from "@/lib/site";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const display = Bricolage_Grotesque({ variable: "--font-display", subsets: ["latin"], weight: ["500", "600", "700", "800"] });

export const metadata: Metadata = {
  title: { default: "SignSpeak · ASL fingerspelling to speech", template: "%s · SignSpeak" },
  description: SITE.tagline,
  openGraph: { title: "SignSpeak", description: SITE.tagline, type: "website" },
};

export const viewport: Viewport = { themeColor: "#07070b" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <div className="aurora" aria-hidden>
          <div className="gridlines" />
          <div className="blob b1" />
          <div className="blob b2" />
          <div className="blob b3" />
          <div className="grain" />
        </div>
        <Providers>
          <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#07070b]/60 backdrop-blur-xl">
            <nav className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <Link href="/" className="group flex items-center gap-2.5 font-display text-lg font-bold tracking-tight">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-pink-500 text-lg shadow-[0_6px_24px_-6px_rgba(192,38,211,0.8)] transition-transform duration-300 group-hover:rotate-[-8deg] group-hover:scale-110">
                  🤟
                </span>
                SignSpeak
              </Link>
              <Suspense fallback={<NavLinksFallback />}>
                <NavLinks />
              </Suspense>
            </nav>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-10">{children}</main>
          <footer className="border-t border-white/[0.06] py-8 text-center text-xs text-zinc-500">
            <p>100% client-side: MediaPipe Hand Landmarker + a custom PyTorch MLP on onnxruntime-web. Your camera feed never leaves the device.</p>
            <p className="mt-1">
              Data: EitanG98/asl_letters (Unlicense), sid220/asl-now-fingerspelling (MIT). ·{" "}
              <a href={SITE.repo} className="underline-offset-4 hover:text-zinc-300 hover:underline">Source on GitHub</a>
            </p>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
