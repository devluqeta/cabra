import * as React from "react";
import { brandAsset, resolveBrandSlug, type BrandSlug } from "@/lib/brands";
import { cn } from "@/lib/utils";

export interface BrandIconProps extends Omit<React.SVGProps<SVGSVGElement>, "name"> {
  /** Slug de marca já resolvido (tem prioridade). */
  slug?: BrandSlug | string;
  /** ID técnico do provedor usado para resolver a marca. */
  providerID?: string | null;
  /** Nome apresentado, usado como fallback de resolução. */
  name?: string | null;
  /** Lado em pixels (o glifo é sempre quadrado, sem distorção). */
  size?: number;
  /** Força traço monocromático herdando a cor do texto. */
  mono?: boolean;
  /** Rótulo acessível alternativo. */
  title?: string;
}

/**
 * Exibe o logotipo oficial de uma marca empacotado localmente.
 * Nunca usa iniciais, emojis ou aproximações: quando não há marca conhecida,
 * cai no glifo genérico de provedor de IA, claramente diferenciado.
 */
export function BrandIcon({
  slug,
  providerID,
  name,
  size = 20,
  mono = false,
  className,
  title,
  style,
  ...props
}: BrandIconProps) {
  const resolved = (slug as string) || resolveBrandSlug(providerID, name);
  const asset = brandAsset(resolved);
  const label = title ?? asset.title;
  const color = mono ? null : asset.hex;
  return (
    <svg
      viewBox={asset.viewBox}
      width={size}
      height={size}
      role="img"
      aria-label={label}
      focusable="false"
      fill="currentColor"
      className={cn("shrink-0", className)}
      style={color ? { ...style, color } : style}
      dangerouslySetInnerHTML={{ __html: asset.body }}
      {...props}
    />
  );
}
