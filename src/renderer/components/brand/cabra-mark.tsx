import * as React from "react";
import { cn } from "@/lib/utils";
import type { MascotState } from "@shared/types";
import markUrl from "@/assets/brand/cabra-mark.png";

/* ------------------------------------------------------------------ */
/* CABRA — identidade visual oficial                                   */
/* A marca é o ícone oficial do produto (cabra tecnológica nas cores    */
/* brasileiras). O arquivo-fonte fica em `build/icon-source.png` e os    */
/* formatos derivados em `src/renderer/assets/brand/` (gerados por       */
/* `npm run icons`). Nada é redesenhado aqui.                            */
/* ------------------------------------------------------------------ */

const STATE_ANIM: Record<MascotState, string> = {
  idle: "mascot-bob",
  working: "mascot-work",
  thinking: "mascot-think",
  running: "mascot-work",
  waiting: "mascot-wait",
  celebrating: "mascot-celebrate",
  error: "mascot-error",
  sleeping: "mascot-sleep",
};

const STATE_LABEL: Record<MascotState, string> = {
  idle: "ociosa",
  working: "trabalhando",
  thinking: "pensando",
  running: "executando",
  waiting: "aguardando",
  celebrating: "comemorando",
  error: "com erro",
  sleeping: "dormindo",
};

/**
 * Símbolo oficial da marca. Legível de 16 a 512 px.
 * `expression` e `smooth` permanecem na assinatura por compatibilidade e são
 * ignorados — a arte oficial é única.
 */
export function CabraMark({
  size = 32,
  className,
  title = "Cabra",
}: {
  size?: number;
  className?: string;
  title?: string;
  expression?: "open" | "wide" | "closed" | "happy";
  smooth?: boolean;
}) {
  return (
    <img
      src={markUrl}
      alt={title}
      width={size}
      height={size}
      draggable={false}
      className={cn("shrink-0 select-none object-contain", className)}
      style={{ width: size, height: size }}
    />
  );
}

/**
 * Mascote oficial do Cabra, com estados animados derivados da marca.
 */
export function CabraMascot({
  state = "idle",
  size = 104,
  animate = true,
  className,
}: {
  state?: MascotState;
  size?: number;
  animate?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn("mascot-root select-none", animate ? STATE_ANIM[state] : "", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Cabra — ${STATE_LABEL[state]}`}
    >
      <CabraMark size={size} />
    </div>
  );
}

/**
 * Logotipo do aplicativo: símbolo + assinatura "Cabra".
 * `orientation` controla o arranjo horizontal ou empilhado.
 */
export function AppLogo({
  size = 30,
  orientation = "horizontal",
  showWordmark = true,
  subtitle,
  className,
}: {
  size?: number;
  orientation?: "horizontal" | "stacked";
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center",
        orientation === "stacked" ? "flex-col gap-1.5" : "gap-2.5",
        className,
      )}
    >
      <CabraMark size={size} />
      {showWordmark ? (
        <span className={cn("min-w-0", orientation === "stacked" && "text-center")}>
          <span className="block font-display text-[17px] font-extrabold leading-none tracking-[-0.02em] text-ink">
            Cabra
          </span>
          {subtitle ? (
            <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-[0.18em] text-ink-faint">
              {subtitle}
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
