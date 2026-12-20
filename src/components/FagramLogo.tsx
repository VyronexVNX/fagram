import { Send } from "lucide-react";
import { cn } from "@/lib/utils";

interface FagramLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

const wordmarkSizes = {
  sm: "text-[21px]",
  md: "text-[32px]",
  lg: "text-[42px]",
} as const;

const markSizes = {
  md: "size-9",
  lg: "size-12",
} as const;

export function FagramLogo({ size = "md", className }: FagramLogoProps) {
  if (size === "sm") {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center font-display font-bold leading-none tracking-[-0.04em] text-foreground",
          wordmarkSizes.sm,
          className,
        )}
      >
        Fagram
      </span>
    );
  }

  return (
    <span className={cn("inline-flex shrink-0 flex-col items-center gap-3 text-foreground", className)}>
      <Send aria-hidden="true" strokeWidth={1.5} className={markSizes[size]} />
      <span className={cn("font-display font-bold leading-none tracking-[-0.04em]", wordmarkSizes[size])}>Fagram</span>
    </span>
  );
}
