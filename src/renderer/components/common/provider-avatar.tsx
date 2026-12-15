import { cn } from "@/lib/utils";

const GRADIENTS: Record<string, string> = {
  openrouter: "from-[#6f5bff] to-[#3c2fa8]",
  tokenharbor: "from-[#2fc5ac] to-[#156a6a]",
  groq: "from-[#f2845b] to-[#a13c2a]",
  google: "from-[#5b9cf8] to-[#2563b8]",
  opencode: "from-[#8f8fa8] to-[#3f4152]",
  nvidia: "from-[#7bbf4c] to-[#2f6b28]",
  orcarouter: "from-[#4f8cff] to-[#27498f]",
  zro: "from-[#c07bff] to-[#5d2f94]",
  freellmapi: "from-[#f0b45c] to-[#9a6720]",
};

const SHORT: Record<string, string> = {
  openrouter: "OR",
  tokenharbor: "TH",
  groq: "GQ",
  google: "GA",
  opencode: "OC",
  nvidia: "NV",
  orcarouter: "OR",
  zro: "ZR",
  freellmapi: "FL",
};

export function providerShort(providerID: string, name?: string): string {
  const known = SHORT[providerID.toLowerCase()];
  if (known) return known;
  const source = (name || providerID).replace(/[^\p{L}\p{N} ]/gu, " ").trim();
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase() || "?";
}

export function ProviderAvatar({
  providerID,
  name,
  size = "md",
  className,
}: {
  providerID: string;
  name?: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const gradient = GRADIENTS[providerID.toLowerCase()] ?? "from-[#5b6070] to-[#2b2f3b]";
  const dimensions =
    size === "lg"
      ? "h-11 w-11 rounded-[13px] text-[13px]"
      : size === "md"
        ? "h-9 w-9 rounded-[11px] text-[11px]"
        : size === "sm"
          ? "h-7 w-7 rounded-[8px] text-[9px]"
          : "h-5 w-5 rounded-[6px] text-[8px]";
  return (
    <span
      aria-hidden
      className={cn(
        "inline-grid shrink-0 place-items-center bg-gradient-to-br font-semibold tracking-[0.04em] text-white/90 shadow-[0_1px_0_rgba(255,255,255,.16)_inset,0_5px_14px_-8px_rgba(0,0,0,.8)] ring-1 ring-inset ring-white/10",
        gradient,
        dimensions,
        className,
      )}
    >
      {providerShort(providerID, name)}
    </span>
  );
}
