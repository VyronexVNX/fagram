import { cn } from "@/lib/utils";

interface FagramLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizes = {
  sm: "w-[76px]",
  md: "w-[134px]",
  lg: "w-[214px]",
} as const;

export function FagramLogo({ size = "md", className }: FagramLogoProps) {
  return (
    <span className={cn("inline-flex shrink-0 items-center", sizes[size], className)}>
      <img
        src="/fagram-logo.png"
        alt="Fagram"
        width={1527}
        height={431}
        decoding="async"
        className="h-auto w-full invert dark:invert-0"
      />
    </span>
  );
}
