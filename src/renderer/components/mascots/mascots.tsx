import { cn } from "@/lib/utils";
import type { MascotId, MascotState } from "@shared/types";

export interface MascotDefinition {
  id: MascotId;
  name: string;
  tagline: string;
  palette: { body: string; accent: string; eye: string; detail: string };
}

export const MASCOTS: MascotDefinition[] = [
  { id: "robot", name: "Nimbus", tagline: "Robô futurista, direto ao ponto.", palette: { body: "#5b6180", accent: "#a89bff", eye: "#c9c2ff", detail: "#2b2f43" } },
  { id: "cat", name: "Byte", tagline: "Gato tecnológico e curioso.", palette: { body: "#6d5a86", accent: "#ff9ad5", eye: "#ffe6f4", detail: "#38294a" } },
  { id: "fox", name: "Vulpe", tagline: "Raposa digital, ágil e atenta.", palette: { body: "#c9723f", accent: "#ffcf8f", eye: "#fff1dc", detail: "#5c2c18" } },
  { id: "jaguar", name: "Onyx", tagline: "Onça cibernética, forte e calma.", palette: { body: "#3b4b3a", accent: "#9fe07a", eye: "#e8ffcf", detail: "#1c261b" } },
  { id: "alien", name: "Zeta", tagline: "Alien tecnológico, curioso e leve.", palette: { body: "#3f8f7c", accent: "#7ff0d6", eye: "#d8fff5", detail: "#173d35" } },
  { id: "minimal", name: "Lumen", tagline: "Assistente minimalista.", palette: { body: "#8f95a8", accent: "#d6dbeb", eye: "#ffffff", detail: "#3a3f52" } },
  { id: "humanoid", name: "Ada", tagline: "Personagem humanoide, focada.", palette: { body: "#8b6fa8", accent: "#c7a9ff", eye: "#f2e8ff", detail: "#3f2d52" } },
  { id: "abstract", name: "Prisma", tagline: "Mascote abstrato, geométrico.", palette: { body: "#4a7bd8", accent: "#8ad0ff", eye: "#eaf6ff", detail: "#1f3a68" } },
];

export function mascotById(id: MascotId): MascotDefinition {
  return MASCOTS.find((item) => item.id === id) ?? MASCOTS[0];
}

const STATE_CLASS: Record<MascotState, string> = {
  idle: "mascot-bob",
  working: "mascot-work",
  thinking: "mascot-think",
  running: "mascot-work",
  waiting: "mascot-wait",
  celebrating: "mascot-celebrate",
  error: "mascot-error",
  sleeping: "mascot-sleep",
};

export function Mascot({
  id,
  state = "idle",
  size = 96,
  animate = true,
  className,
}: {
  id: MascotId;
  state?: MascotState;
  size?: number;
  animate?: boolean;
  className?: string;
}) {
  const definition = mascotById(id);
  return (
    <div
      className={cn("mascot-root select-none", animate ? STATE_CLASS[state] : "", className)}
      style={{ width: size, height: size }}
      aria-label={`${definition.name} — ${stateLabel(state)}`}
      role="img"
    >
      <svg viewBox="0 0 120 120" width={size} height={size}>
        <MascotArt id={id} palette={definition.palette} animate={animate} />
      </svg>
    </div>
  );
}

export function stateLabel(state: MascotState): string {
  const labels: Record<MascotState, string> = {
    idle: "ocioso",
    working: "trabalhando",
    thinking: "pensando",
    running: "executando",
    waiting: "aguardando",
    celebrating: "comemorando",
    error: "erro",
    sleeping: "dormindo",
  };
  return labels[state];
}

function MascotArt({ id, palette, animate }: { id: MascotId; palette: MascotDefinition["palette"]; animate: boolean }) {
  const { body, accent, eye, detail } = palette;
  const glow = <ellipse cx="60" cy="106" rx="26" ry="5" fill="rgba(0,0,0,0.35)" />;
  const eyes = (
    <g className={animate ? "mascot-eyes" : undefined} fill={eye}>
      <circle cx="46" cy="56" r="5.2" />
      <circle cx="74" cy="56" r="5.2" />
      <circle cx="47.5" cy="54.4" r="1.6" fill={detail} opacity="0.6" />
      <circle cx="75.5" cy="54.4" r="1.6" fill={detail} opacity="0.6" />
    </g>
  );

  switch (id) {
    case "robot":
      return (
        <g>
          {glow}
          <line x1="60" y1="20" x2="60" y2="30" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          <circle cx="60" cy="18" r="4" fill={accent} />
          <rect x="30" y="30" width="60" height="52" rx="16" fill={body} />
          <rect x="36" y="36" width="48" height="30" rx="10" fill={detail} />
          {eyes}
          <rect x="50" y="68" width="20" height="4" rx="2" fill={accent} />
          <rect x="24" y="52" width="8" height="18" rx="4" fill={accent} opacity="0.7" />
          <rect x="88" y="52" width="8" height="18" rx="4" fill={accent} opacity="0.7" />
          <rect x="42" y="84" width="12" height="10" rx="4" fill={detail} />
          <rect x="66" y="84" width="12" height="10" rx="4" fill={detail} />
        </g>
      );
    case "cat":
      return (
        <g>
          {glow}
          <path d="M32 40 L30 20 L48 32 Z" fill={body} />
          <path d="M88 40 L90 20 L72 32 Z" fill={body} />
          <path d="M35 42 L34 29 L44 35 Z" fill={accent} opacity="0.8" />
          <path d="M85 42 L86 29 L76 35 Z" fill={accent} opacity="0.8" />
          <ellipse cx="60" cy="58" rx="30" ry="26" fill={body} />
          {eyes}
          <path d="M57 66 l3 3 l3 -3" stroke={eye} strokeWidth="2" fill="none" strokeLinecap="round" />
          <line x1="30" y1="62" x2="18" y2="58" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="30" y1="66" x2="18" y2="68" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="90" y1="62" x2="102" y2="58" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="90" y1="66" x2="102" y2="68" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case "fox":
      return (
        <g>
          {glow}
          <path d="M30 46 L26 18 L48 34 Z" fill={body} />
          <path d="M90 46 L94 18 L72 34 Z" fill={body} />
          <path d="M34 44 L32 26 L45 35 Z" fill={detail} />
          <path d="M86 44 L88 26 L75 35 Z" fill={detail} />
          <ellipse cx="60" cy="58" rx="28" ry="25" fill={body} />
          <path d="M60 58 l-14 12 q14 10 28 0 Z" fill={accent} opacity="0.6" />
          {eyes}
          <ellipse cx="60" cy="72" rx="5" ry="3.5" fill={detail} />
        </g>
      );
    case "jaguar":
      return (
        <g>
          {glow}
          <ellipse cx="34" cy="38" rx="8" ry="8" fill={body} />
          <ellipse cx="86" cy="38" rx="8" ry="8" fill={body} />
          <ellipse cx="60" cy="58" rx="31" ry="27" fill={body} />
          {[...Array(6)].map((_, index) => (
            <circle key={index} cx={38 + (index % 3) * 18} cy={index < 3 ? 40 : 46} r="2.6" fill={detail} opacity="0.8" />
          ))}
          {eyes}
          <ellipse cx="60" cy="70" rx="7" ry="4.4" fill={accent} opacity="0.8" />
          <circle cx="60" cy="69" r="2" fill={detail} />
        </g>
      );
    case "alien":
      return (
        <g>
          {glow}
          <line x1="44" y1="26" x2="38" y2="14" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
          <line x1="76" y1="26" x2="82" y2="14" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="37" cy="12" r="3.4" fill={accent} />
          <circle cx="83" cy="12" r="3.4" fill={accent} />
          <ellipse cx="60" cy="56" rx="30" ry="30" fill={body} />
          <ellipse cx="47" cy="54" rx="9" ry="12" fill={eye} />
          <ellipse cx="73" cy="54" rx="9" ry="12" fill={eye} />
          <circle cx="47" cy="56" r="4" fill={detail} />
          <circle cx="73" cy="56" r="4" fill={detail} />
          <path d="M54 74 q6 5 12 0" stroke={detail} strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      );
    case "minimal":
      return (
        <g>
          {glow}
          <circle cx="60" cy="58" r="30" fill={body} />
          <circle cx="48" cy="54" r="4" fill={eye} />
          <circle cx="72" cy="54" r="4" fill={eye} />
          <path d="M50 70 q10 6 20 0" stroke={accent} strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="60" cy="58" r="30" fill="none" stroke={accent} strokeWidth="2" opacity="0.4" />
        </g>
      );
    case "humanoid":
      return (
        <g>
          {glow}
          <path d="M34 34 q26 -18 52 0 q6 10 0 18 l-52 0 q-6 -8 0 -18 Z" fill={detail} />
          <rect x="34" y="42" width="52" height="40" rx="18" fill={body} />
          <rect x="38" y="50" width="44" height="16" rx="8" fill={detail} />
          <circle cx="50" cy="58" r="3.4" fill={eye} />
          <circle cx="70" cy="58" r="3.4" fill={eye} />
          <path d="M54 74 q6 4 12 0" stroke={accent} strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      );
    default:
      return (
        <g>
          {glow}
          <circle cx="60" cy="58" r="22" fill={body} />
          <circle cx="60" cy="58" r="30" fill="none" stroke={accent} strokeWidth="2" opacity="0.5" strokeDasharray="6 8" />
          <path d="M60 58 L80 34" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          <circle cx="60" cy="58" r="6" fill={accent} />
          <circle cx="84" cy="32" r="4" fill={eye} />
          <circle cx="38" cy="80" r="3" fill={accent} opacity="0.7" />
        </g>
      );
  }
}