"use client";

import Link from "next/link";
import { cva, type VariantProps } from "class-variance-authority";
import { motion, type HTMLMotionProps } from "motion/react";
import { cn, springs } from "@/lib/utils";

const buttonVariants = cva(
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium outline-none transition-[background,box-shadow,color,border-color] focus-visible:ring-2 focus-visible:ring-violet-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#07070b] disabled:pointer-events-none disabled:opacity-45",
  {
    variants: {
      variant: {
        primary:
          "bg-gradient-to-br from-violet-500 via-fuchsia-500 to-pink-500 text-white shadow-[0_8px_30px_-6px_rgba(192,38,211,0.55)] hover:shadow-[0_12px_40px_-6px_rgba(192,38,211,0.75)]",
        glass: "border border-white/10 bg-white/[0.06] text-zinc-100 backdrop-blur-md hover:border-white/20 hover:bg-white/[0.1]",
        ghost: "text-zinc-300 hover:bg-white/[0.06] hover:text-white",
        danger: "border border-red-400/30 bg-red-500/10 text-red-100 hover:bg-red-500/20",
      },
      size: {
        sm: "h-9 px-3 text-sm",
        md: "h-11 px-5 text-sm",
        lg: "h-13 px-7 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: { variant: "glass", size: "md" },
  },
);

export type ButtonProps = HTMLMotionProps<"button"> & VariantProps<typeof buttonVariants>;

const MotionLink = motion.create(Link);

/** Same look and spring as Button, rendered as a link (no nested interactive elements). */
export function LinkButton({
  className,
  variant,
  size,
  href,
  ...props
}: Omit<HTMLMotionProps<"a">, "href"> & VariantProps<typeof buttonVariants> & { href: string }) {
  const shared = {
    whileHover: { y: -2, scale: 1.03 },
    whileTap: { scale: 0.93, y: 0 },
    transition: springs.bouncy,
    className: cn(buttonVariants({ variant, size }), className),
  };
  if (href.startsWith("#") || href.startsWith("http")) return <motion.a href={href} {...shared} {...props} />;
  return <MotionLink href={href} {...shared} {...(props as object)} />;
}

/** shadcn-style Button with a spring hover lift and a squishy press. */
export function Button({ className, variant, size, ...props }: ButtonProps) {
  return (
    <motion.button
      whileHover={{ y: -2, scale: 1.03 }}
      whileTap={{ scale: 0.93, y: 0 }}
      transition={springs.bouncy}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
