// Adapted from Watermelon UI "shimmer-button" (MIT).
import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/utils";

type Variant = "melon" | "ghost" | "rind" | "danger";
interface Props extends HTMLMotionProps<"button"> { variant?: Variant; size?: "sm" | "md" | "lg" }

const styles: Record<Variant, string> = {
  melon: "bg-rind text-white shadow-sm shadow-rind/20 hover:brightness-110",
  rind: "bg-rind text-white shadow-sm shadow-rind/20 hover:brightness-110",
  ghost: "bg-ink-2 text-zinc-100 border border-line hover:bg-ink-3",
  danger: "bg-flesh/10 text-flesh border border-flesh/40 hover:bg-flesh/15",
};
const sizes = { sm: "px-3 py-1.5 text-xs rounded-lg", md: "px-4 py-2.5 text-sm rounded-xl", lg: "px-6 py-3.5 text-base rounded-xl" };

/** Primary buttons (melon/rind) get a soft shine on hover; the rest stay quiet. Defaults to type="button" so it never submits a form by accident. */
export function ShimmerButton({ children, className, variant = "melon", size = "md", disabled, type = "button", ...props }: Props) {
  const shine = variant === "melon" || variant === "rind";
  return (
    <motion.button
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={{ type: "spring", stiffness: 420, damping: 24 }}
      type={type}
      disabled={disabled}
      className={cn(
        "group relative inline-flex shrink-0 items-center justify-center gap-2 overflow-hidden font-semibold tracking-tight whitespace-nowrap transition-[filter,background-color,border-color]",
        "disabled:cursor-not-allowed disabled:opacity-40",
        styles[variant], sizes[size], className,
      )}
      {...props}
    >
      <span className="relative z-10 inline-flex items-center gap-2">{children as React.ReactNode}</span>
      {shine && <span aria-hidden className="absolute inset-0 -translate-x-full bg-linear-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full" />}
    </motion.button>
  );
}
