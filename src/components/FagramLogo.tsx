import { cn } from "@/lib/utils";

interface FagramLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
  showGlow?: boolean;
}

const lightLogoUrl = "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/file_00000000120c81f497547b44c9400327-VBDhS1KzhSom8MrfEiLhCHpKXyxFSa.png";
const darkLogoUrl = "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/file_0000000085e08243b040961309c2dc05-BTh80f9Ia6ttQPTL1onSEEzauS1IfA.png";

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
        src={lightLogoUrl}
        alt="Fagram"
        width={2152}
        height={724}
        decoding="async"
        className="h-full w-full rounded-lg object-contain dark:hidden"
      />
      <img
        src={darkLogoUrl}
        alt="Fagram"
        width={2152}
        height={724}
        decoding="async"
        className="hidden h-full w-full rounded-lg object-contain dark:block"
      />
    </span>
  );
}
