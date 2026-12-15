import { ProviderLogo, type ProviderLogoSize } from "@/components/brand/provider-logo";
import { cn } from "@/lib/utils";

/**
 * @deprecated Use {@link ProviderLogo}. Mantido como alias para os pontos de
 * uso existentes; agora renderiza o logotipo real da marca — nunca iniciais.
 */
export function ProviderAvatar({
  providerID,
  name,
  size = "md",
  className,
}: {
  providerID: string;
  name?: string;
  size?: ProviderLogoSize;
  className?: string;
}) {
  return <ProviderLogo providerID={providerID} name={name} size={size} className={cn(className)} />;
}

/** Iniciais de fallback — não usadas na interface; apenas utilitário de texto. */
export function providerShort(providerID: string, name?: string): string {
  const source = (name || providerID).replace(/[^\p{L}\p{N} ]/gu, " ").trim();
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase() || "?";
}
