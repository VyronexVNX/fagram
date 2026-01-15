import { cn } from "@/lib/utils";

interface FagramLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
  showGlow?: boolean;
}

const sizes = {
  sm: { width: 24, height: 24, padding: "p-1.5" },
  md: { width: 40, height: 40, padding: "p-2.5" },
  lg: { width: 56, height: 56, padding: "p-3.5" },
};

export function FagramLogo({ size = "md", className, showGlow = false }: FagramLogoProps) {
  const { width, height, padding } = sizes[size];

  return (
    <div className={cn("relative", className)}>
      {showGlow && (
        <div className="absolute inset-0 gradient-primary rounded-full blur-xl opacity-40" />
      )}
      <div className={cn("relative gradient-primary rounded-full", padding, showGlow && "glow-primary")}>
        <svg
          width={width}
          height={height}
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="text-primary-foreground"
        >
          {/* Chat bubble base */}
          <path
            d="M6 12C6 8.68629 8.68629 6 12 6H36C39.3137 6 42 8.68629 42 12V30C42 33.3137 39.3137 36 36 36H18L10 44V36H12C8.68629 36 6 33.3137 6 30V12Z"
            fill="currentColor"
            fillOpacity="0.2"
          />
          {/* Stylized F with paper plane accent */}
          <path
            d="M16 14H32V18H20V22H28V26H20V34H16V14Z"
            fill="currentColor"
          />
          {/* Paper plane accent */}
          <path
            d="M30 20L40 10L38 22L30 20Z"
            fill="currentColor"
            fillOpacity="0.8"
          />
          <path
            d="M30 20L34 28L38 22L30 20Z"
            fill="currentColor"
            fillOpacity="0.6"
          />
        </svg>
      </div>
    </div>
  );
}
