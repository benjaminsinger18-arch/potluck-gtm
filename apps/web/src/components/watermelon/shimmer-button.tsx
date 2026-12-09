// Adapted from Watermelon UI "shimmer-button" (MIT).
import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/utils";

type Variant = "melon" | "ghost" | "rind" | "danger";
interface Props extends HTMLMotionProps<"button"> { variant?: Variant; size?: "sm" | "md" | "lg" }

const styles: Record<Variant, string> = {
  melon: "bg-rind text-white hover:brightness-110",
  rind: "bg-rind text-white",
  ghost: "bg-ink-2 text-zinc-100 border border-line hover:border-zinc-500",
  danger: "bg-flesh/10 text-flesh border border-flesh/40 hover:bg-flesh/15",
};
const sizes = { sm: "px-3 py-1.5 text-xs", md: "px-4 py-2.5 text-sm", lg: "px-6 py-3.5 text-base" };

export function ShimmerButton({ children, className, variant = "melon", size = "md", disabled, ...props }: Props) {
  return (
    <motion.button
      whileHover={disabled ? undefined : { y: -1, scale: 1.02 }}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={{ type: "spring", stiffness: 380, damping: 20 }}
      disabled={disabled}
      className={cn(
        "group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl font-semibold tracking-tight",
        "disabled:cursor-not-allowed disabled:opacity-40",
        styles[variant], sizes[size], className,
      )}
      {...props}
    >
      <span className="relative z-10 inline-flex items-center gap-2">{children as React.ReactNode}</span>
      <span className="absolute inset-0 -translate-x-full bg-linear-to-r from-transparent via-white/30 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
    </motion.button>
  );
}
