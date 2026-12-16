import { Cpu, Github, Heart, Palette, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CabraMascot, CabraMark } from "@/components/brand/cabra-mark";
import { useBootstrap } from "@/hooks/use-api";

const STACK = [
  "Electron 39",
  "React 19",
  "TypeScript estrito",
  "Vite 7",
  "Tailwind CSS 4",
  "Radix UI",
  "TanStack Query",
  "Recharts",
  "SQLite",
  "DPAPI",
];

const IDENTITY = [
  { label: "Preto", value: "#000000" },
  { label: "Noite", value: "#090909" },
  { label: "Grafite", value: "#262626" },
  { label: "Vermelho neon", value: "#FF1738" },
  { label: "Vermelho primário", value: "#E5092F" },
  { label: "Vermelho profundo", value: "#B80020" },
  { label: "Vermelho pálido", value: "#FFE3E8" },
  { label: "Branco", value: "#FFFFFF" },
];

export function AboutPage() {
  const { data } = useBootstrap();
  const version = data?.system?.appVersion ?? "3.2.0";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sobre"
        title="Cabra"
        subtitle="Sua IA. Seu controle. Um centro de controle local para provedores, modelos, cotas, uso e agentes de IA."
      />

      <section className="hero-band overflow-hidden">
        <div className="flex flex-col items-start gap-6 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/80">
              <Sparkles className="h-3 w-3 text-red-neon" />
              Red Neon AI Control Center
            </div>
            <h2 className="font-display text-[30px] font-extrabold leading-none tracking-[-0.03em] text-white sm:text-[38px]">
              O jeito direto de
              <br />
              controlar <span className="text-red-soft">IA</span> de verdade.
            </h2>
            <p className="max-w-xl text-[13px] leading-relaxed text-white/70">
              Provedores, modelos, cotas e agentes monitorados a partir de dados reais da sua instalação
              local. Nada é estimado sem indicação, nada é enviado para fora da sua máquina.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge variant="accent">v{version}</Badge>
              <Badge variant="neutral" className="border-white/20 bg-white/5 text-white/70">
                Windows 10/11
              </Badge>
              <Badge variant="neutral" className="border-white/20 bg-white/5 text-white/70">
                MIT
              </Badge>
            </div>
          </div>
          <div className="shrink-0 self-center">
            <div className="rounded-3xl border border-white/10 bg-black/40 p-4">
              <CabraMascot state="celebrating" size={168} />
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-accent" />
              <CardTitle>Identidade Red Neon</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <div className="flex items-center gap-3">
              <CabraMark size={44} />
              <div className="min-w-0">
                <div className="text-[12px] font-bold text-ink">Cabra de corpo inteiro</div>
                <div className="text-[11px] text-ink-muted">
                  De perfil, olhando para a direita, sobre fundo vermelho sólido.
                </div>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2 pt-1">
              {IDENTITY.map((item) => (
                <div key={item.value} className="overflow-hidden rounded-lg border border-line">
                  <div className="h-10" style={{ background: item.value }} />
                  <div className="px-1.5 py-1">
                    <div className="truncate text-[9px] font-bold text-ink-soft">{item.label}</div>
                    <div className="font-mono text-[8px] text-ink-faint">{item.value}</div>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] leading-relaxed text-ink-muted">
              Preto, branco e vermelho são as únicas cores de sistema. Os logotipos oficiais dos provedores
              preservam suas cores originais porque são marcas de terceiros.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-accent" />
              <CardTitle>Tecnologia</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {STACK.map((item) => (
                <Badge key={item} variant="outline" className="tracking-normal">
                  {item}
                </Badge>
              ))}
            </div>
            <div className="space-y-2 border-t border-line pt-3">
              <Row icon={ShieldCheck} label="Credenciais" value="Cofre DPAPI do Windows" />
              <Row icon={Zap} label="Dados" value="SQLite local com WAL" />
              <Row icon={Heart} label="Prompts e respostas" value="Nunca armazenados" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Github className="h-4 w-4 text-accent" />
              <CardTitle>Projeto</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-[11px] leading-relaxed text-ink-muted">
            <p>
              Criado por <span className="font-bold text-ink">Lucas de Almeida</span> — marca Lucas Dev BR.
            </p>
            <div className="space-y-1.5">
              <Row label="Repositório" value="devluqeta/cabra" />
              <Row label="Licença" value="MIT" />
              <Row label="Versão" value={`Cabra ${version}`} />
            </div>
            <Button asChild variant="secondary" className="w-full">
              <a href="https://github.com/devluqeta/cabra" target="_blank" rel="noreferrer">
                <Github className="h-3.5 w-3.5" />
                Abrir no GitHub
              </a>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Row({
  icon: Icon,
  label,
  value,
}: {
  icon?: typeof ShieldCheck;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="inline-flex items-center gap-1.5 text-ink-faint">
        {Icon ? <Icon className="h-3 w-3" /> : null}
        {label}
      </span>
      <span className="truncate text-right font-medium text-ink-soft">{value}</span>
    </div>
  );
}
