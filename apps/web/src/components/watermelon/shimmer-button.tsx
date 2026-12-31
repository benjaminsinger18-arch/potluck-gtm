// The app's button. Began as Watermelon UI's "shimmer-button" (MIT), in the sizes shadcn/ui uses (MIT). The press is after Spell UI's "pop-button" (MIT).
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type Variant = "melon" | "ghost" | "rind" | "danger";
interface Props extends ComponentProps<"button"> { variant?: Variant; size?: "sm" | "md" | "lg" }

const solid = "pop-press bg-(--btn) text-(--on-btn)";
const styles: Record<Variant, string> = {
  melon: solid, rind: solid,
  ghost: "border border-line bg-ink-2 text-zinc-100 hover:bg-ink-3",
  danger: "border border-flesh/40 text-flesh hover:bg-flesh/10",
};
const sizes = { sm: "min-h-8 px-3 text-xs", md: "min-h-9 px-4 text-sm", lg: "min-h-11 px-5 text-base" };

/** Defaults to type="button" so it never submits a form by accident. */
export function ShimmerButton({ children, className, variant = "melon", size = "md", type = "button", ...props }: Props) {
  return (
    <button type={type} className={cn("inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-semibold whitespace-nowrap transition-[background-color,color,box-shadow,transform] duration-100 select-none disabled:cursor-not-allowed disabled:opacity-40", styles[variant], sizes[size], className)} {...props}>
      {children}
    </button>
  );
}
