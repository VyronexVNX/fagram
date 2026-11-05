import { cn } from "@/lib/utils";

interface FagramLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
  showGlow?: boolean;
}

const sizes = {
  sm: "h-8 w-24",
  md: "h-14 w-[168px]",
  lg: "h-[84px] w-[252px]",
} as const;

export function FagramLogo({ size = "md", className, showGlow = false }: FagramLogoProps) {
  return (
    <span className={cn("relative isolate inline-flex shrink-0 items-center", sizes[size], className)}>
      {showGlow && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 inset-y-3 -z-10 rounded-full bg-primary/20 blur-2xl"
        />
      )}
      <img
        src="/fagram-logo.png"
        alt="Fagram"
        width={2172}
        height={724}
        decoding="async"
        className="h-full w-full rounded-lg object-contain"
      />
    </span>
  );
}
