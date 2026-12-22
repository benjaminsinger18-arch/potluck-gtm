// Adapted from Watermelon UI "shimmer-button" (MIT). The surface is liquid glass (see components/liquid-glass).
import type { ComponentProps } from "react";
import { GlassLayer } from "@/components/liquid-glass/glass-layer";
import { cn } from "@/lib/utils";

type Variant = "melon" | "ghost" | "rind" | "danger" | "clear";
interface Props extends ComponentProps<"button"> { variant?: Variant; size?: "sm" | "md" | "lg" }

const styles: Record<Variant, string> = {
  melon: "bg-rind text-white shadow-md shadow-rind/25",
  rind: "bg-rind text-white shadow-md shadow-rind/25",
  clear: "border border-white/60 bg-white/80 text-seed",
  ghost: "border border-line bg-ink-2/80 text-zinc-100 shadow-xs hover:border-rind/40 hover:bg-ink-2 active:scale-[0.97]",
  danger: "border border-flesh/40 bg-flesh/10 text-flesh hover:bg-flesh/15 active:scale-[0.97]",
};
const sizes = { sm: "px-3.5 py-1.5 text-xs", md: "px-5 py-2.5 text-sm", lg: "px-7 py-3.5 text-base" };

/** `clear` sits on the coloured Next card: mostly white in both themes, so its dark label always reads. */
const ON_COLOUR = { tintColor: "#ffffff", dark: { tintColor: "#ffffff", tint: 0.78 } };

/** Primary buttons are liquid glass: they swell under the pointer and stretch when pulled. The rest stay quiet. Defaults to type="button" so it never submits a form by accident. */
export function ShimmerButton({ children, className, variant = "melon", size = "md", disabled, type = "button", ...props }: Props) {
  const glass = variant === "melon" || variant === "rind" || variant === "clear";
  return (
    <button type={type} disabled={disabled} {...(glass ? { "data-glass-host": "" } : {})}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-semibold tracking-tight whitespace-nowrap select-none",
        !glass && "transition-[background-color,border-color,scale]",
        "disabled:cursor-not-allowed disabled:opacity-40",
        styles[variant], sizes[size], className,
      )}
      {...props}>
      {glass && <GlassLayer material={variant === "clear" ? "clear" : "tinted"} tint={variant === "clear" ? 0.78 : undefined} optics={variant === "clear" ? ON_COLOUR : undefined} disabled={disabled} />}
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </button>
  );
}
