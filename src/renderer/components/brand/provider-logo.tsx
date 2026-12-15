import * as React from "react";
import { BrandIcon } from "@/components/brand/brand-icon";
import { brandAsset, resolveBrandSlug } from "@/lib/brands";
import { cn } from "@/lib/utils";

export type ProviderLogoSize = "xs" | "sm" | "md" | "lg";

const CHIP: Record<ProviderLogoSize, string> = {
  xs: "h-5 w-5 rounded-[7px]",
  sm: "h-7 w-7 rounded-[9px]",
  md: "h-9 w-9 rounded-[11px]",
  lg: "h-11 w-11 rounded-[13px]",
};

const GLYPH: Record<ProviderLogoSize, number> = { xs: 13, sm: 17, md: 21, lg: 25 };

export interface ProviderLogoProps {
  providerID: string;
  name?: string;
  size?: ProviderLogoSize;
  /** Renderiza apenas o glifo, sem o "chip" de fundo. */
  bare?: boolean;
  className?: string;
}

/**
 * Identidade visual de um provedor: chip arredondado com o logotipo real,
 * colorido com a cor oficial da marca e adaptado ao tema claro/escuro.
 */
export function ProviderLogo({ providerID, name, size = "md", bare = false, className }: ProviderLogoProps) {
  const slug = resolveBrandSlug(providerID, name);
  const { hex, title } = brandAsset(slug);
  if (bare) {
    return <BrandIcon slug={slug} size={GLYPH[size]} name={name} providerID={providerID} className={className} />;
  }
  return (
    <span
      className={cn("brand-chip inline-grid shrink-0 place-items-center", CHIP[size], className)}
      style={hex ? ({ "--brand": hex } as React.CSSProperties) : undefined}
      aria-hidden={false}
    >
      <BrandIcon slug={slug} size={GLYPH[size]} title={name ? `${name} — ${title}` : title} />
    </span>
  );
}
