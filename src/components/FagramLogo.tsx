import { cn } from "@/lib/utils";

interface FagramLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizes = {
  sm: "h-6 w-[72px]",
  md: "h-10 w-[120px]",
  lg: "h-[68px] w-[204px]",
} as const;

export function FagramLogo({ size = "md", className }: FagramLogoProps) {
  return (
    <span className={cn("inline-flex shrink-0 items-center", sizes[size], className)}>
      <img
        src="/fagram-logo.png"
        alt="Fagram"
        width={2048}
        height={682}
        decoding="async"
        className="h-full w-full object-contain invert dark:invert-0"
      />
    </span>
  );
}
