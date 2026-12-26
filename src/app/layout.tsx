import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { SITE } from "@/lib/site";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "SignSpeak · ASL fingerspelling to speech", template: "%s · SignSpeak" },
  description: SITE.tagline,
};

export const viewport: Viewport = { themeColor: "#0b0b10" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <header className="sticky top-0 z-20 border-b border-white/5 bg-[#0b0b10]/70 backdrop-blur">
          <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-500 text-lg">🤟</span>
              SignSpeak
            </Link>
            <div className="flex items-center gap-1 text-sm text-zinc-400">
              <Link href="/" className="rounded-lg px-3 py-1.5 hover:bg-white/5 hover:text-white">Translator</Link>
              <Link href="/metrics" className="rounded-lg px-3 py-1.5 hover:bg-white/5 hover:text-white">Model metrics</Link>
              <a href={SITE.repo} target="_blank" rel="noreferrer" className="rounded-lg px-3 py-1.5 hover:bg-white/5 hover:text-white">GitHub ↗</a>
            </div>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
        <footer className="border-t border-white/5 py-6 text-center text-xs text-zinc-500">
          100% client-side: MediaPipe Hand Landmarker + a custom PyTorch MLP running in onnxruntime-web. Your camera feed never leaves the device.
        </footer>
      </body>
    </html>
  );
}
