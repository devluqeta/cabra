import { useState } from "react";
import {
  Bell,
  Bot,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  Gauge,
  Network,
  Palette,
  Sparkles,
  Zap,
} from "lucide-react";
import { PageHeader, SectionHeading } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { FieldHint, Input, Label, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { StatCard } from "@/components/common/stat-card";
import { RadialGauge } from "@/components/charts/radial-gauge";
import { ReliabilityBadge, StateBadge, StatusDot } from "@/components/common/status";
import { EmptyStrip, InfoTip } from "@/components/common/feedback";
import { CabraMark, CabraMascot } from "@/components/brand/cabra-mark";
import { cn } from "@/lib/utils";

const RED_PALETTE: Array<{ token: string; value: string; label: string; text?: string }> = [
  { token: "red-neon", value: "#FF1738", label: "Vermelho neon" },
  { token: "red-primary", value: "#E5092F", label: "Vermelho primário" },
  { token: "red-deep", value: "#B80020", label: "Vermelho profundo" },
  { token: "red-dark", value: "#780014", label: "Vermelho escuro" },
  { token: "red-soft", value: "#FF5269", label: "Vermelho suave", text: "#090909" },
  { token: "red-pale", value: "#FFE3E8", label: "Vermelho pálido", text: "#090909" },
];

const NEUTRAL_PALETTE: Array<{ token: string; value: string; label: string; text?: string }> = [
  { token: "pure-black", value: "#000000", label: "Preto absoluto" },
  { token: "night", value: "#090909", label: "Noite" },
  { token: "dark-surface", value: "#121212", label: "Superfície escura" },
  { token: "dark-elevated", value: "#1B1B1B", label: "Escuro elevado" },
  { token: "graphite", value: "#262626", label: "Grafite" },
  { token: "gray", value: "#777777", label: "Cinza" },
  { token: "silver", value: "#B8B8B8", label: "Prata", text: "#090909" },
  { token: "soft-white", value: "#F5F5F5", label: "Branco suave", text: "#090909" },
  { token: "pure-white", value: "#FFFFFF", label: "Branco absoluto", text: "#090909" },
];

const SEMANTIC_SWATCHES = [
  { cls: "bg-canvas", label: "canvas" },
  { cls: "bg-surface", label: "surface" },
  { cls: "bg-panel", label: "panel" },
  { cls: "bg-elevated", label: "elevated" },
  { cls: "bg-raised", label: "raised" },
  { cls: "bg-accent", label: "accent" },
  { cls: "bg-accent-soft", label: "accent-soft" },
  { cls: "bg-accent-dim", label: "accent-dim" },
  { cls: "bg-success", label: "success" },
  { cls: "bg-warning-fill", label: "warning-fill" },
  { cls: "bg-clay-fill", label: "clay-fill" },
  { cls: "bg-danger", label: "danger" },
  { cls: "bg-info", label: "info (neutro)" },
  { cls: "bg-sidebar", label: "sidebar" },
];

const CHART_SWATCHES = ["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-chart-4", "bg-chart-5", "bg-chart-6"];

export function DesignSystemPage() {
  const [switchOn, setSwitchOn] = useState(true);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Referência viva"
        title="Design System"
        subtitle="Identidade Red Neon em preto, branco e vermelho, com cores semânticas independentes para estados operacionais. Use esta tela para validar qualquer alteração visual nos temas claro e escuro."
      />

      <div className="hero-band flex flex-wrap items-center justify-between gap-5 p-5">
        <div className="flex items-center gap-4">
          <CabraMark size={54} />
          <div>
            <div className="text-[15px] font-extrabold text-white">CABRA · Red Neon AI Control Center</div>
            <div className="text-[11px] font-medium text-white/65">
              A marca é preta, branca e vermelha. Verde, âmbar, vermelho e cinza aparecem apenas como estados reais — nunca como decoração.
            </div>
          </div>
        </div>
        <CabraMascot state="idle" size={96} />
      </div>

      <section>
        <SectionHeading
          title="Paleta vermelha oficial"
          description="A cor de identidade do Cabra, do neon ao escuro. Centralizada em tokens."
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {RED_PALETTE.map((color) => (
            <Swatch key={color.token} {...color} />
          ))}
        </div>
      </section>

      <section>
        <SectionHeading title="Neutros oficiais" description="Preto e branco formam toda a estrutura da interface." />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {NEUTRAL_PALETTE.map((color) => (
            <Swatch key={color.token} {...color} />
          ))}
        </div>
      </section>

      <section>
        <SectionHeading title="Tokens semânticos" description="Reagem ao tema. Sucesso/verde = conectado ou saudável; atenção/âmbar = conectando ou verificando; erro/vermelho = desconectado ou crítico; cinza = pausado, desativado ou desconhecido. O vermelho da marca nunca significa saúde." />
        <div className="surface-card grid grid-cols-3 gap-2 p-3 sm:grid-cols-5 lg:grid-cols-7">
          {SEMANTIC_SWATCHES.map((item) => (
            <div key={item.cls} className="flex flex-col gap-1.5">
              <span className={cn("h-10 rounded-lg border border-line-strong", item.cls)} />
              <span className="text-[9px] font-bold text-ink-muted">{item.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionHeading
          title="Paleta de gráficos"
          description="Anéis e séries em vermelho e neutros — sempre distinguíveis nos dois temas."
        />
        <div className="surface-card flex gap-2 p-3">
          {CHART_SWATCHES.map((cls, index) => (
            <div key={cls} className="flex-1">
              <span className={cn("block h-12 rounded-lg", cls)} />
              <span className="mt-1 block text-center text-[9px] font-bold text-ink-muted">chart-{index + 1}</span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionHeading title="Tipografia" description="Nunito · 800 títulos, 700 subtítulos/botões, 500 corpo." />
        <Card>
          <CardContent className="space-y-2">
            <h1 className="font-display text-[30px] font-extrabold tracking-[-0.03em] text-ink">Título principal 30/800</h1>
            <h2 className="font-display text-[20px] font-extrabold text-ink">Título de seção 20/800</h2>
            <h3 className="font-display text-[15px] font-bold text-ink">Subtítulo 15/700</h3>
            <p className="text-[13px] font-medium leading-relaxed text-ink-muted">
              Corpo de texto 13/500. O texto corrido é neutro; o vermelho aparece em títulos destacados, números
              importantes e ações.
            </p>
            <p className="font-display text-[24px] font-extrabold tabular text-accent">1.234.567 tokens</p>
          </CardContent>
        </Card>
      </section>

      <section>
        <SectionHeading title="Botões" description="Feedback físico discreto, contorno fino e brilho neon na ação principal." />
        <Card>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Button variant="primary">Primário</Button>
            <Button variant="success">
              <CircleCheck className="h-4 w-4" /> Sucesso
            </Button>
            <Button variant="warning">Atenção</Button>
            <Button variant="outline">Contorno vermelho</Button>
            <Button variant="secondary">Secundário</Button>
            <Button variant="ghost">Fantasma</Button>
            <Button variant="subtle">Sutil</Button>
            <Button variant="danger">
              <CircleAlert className="h-4 w-4" /> Crítico
            </Button>
            <Button variant="primary" loading>
              Carregando
            </Button>
            <Button variant="primary" size="sm">
              Pequeno
            </Button>
            <Button variant="primary" size="lg">
              Grande
            </Button>
            <Button variant="secondary" size="icon" aria-label="Notificações">
              <Bell className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      </section>

      <section>
        <SectionHeading title="Badges e estados" description="Sempre cor + ícone + texto — nunca apenas cor." />
        <Card>
          <CardContent className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral">neutro</Badge>
            <Badge variant="accent" dot>
              ativo
            </Badge>
            <Badge variant="success" dot>
              saudável
            </Badge>
            <Badge variant="warning" dot>
              atenção
            </Badge>
            <Badge variant="danger" dot>
              crítico
            </Badge>
            <Badge variant="info" dot>
              informação
            </Badge>
            <Badge variant="spark" dot>
              secundário
            </Badge>
            <Badge variant="outline">contorno</Badge>
            <StateBadge state="healthy" />
            <StateBadge state="warning" />
            <StateBadge state="critical" />
            <StateBadge state="unknown" />
            <ReliabilityBadge reliability="official" />
            <ReliabilityBadge reliability="header" />
            <ReliabilityBadge reliability="estimated" />
            <ReliabilityBadge reliability="manual" />
            <span className="inline-flex items-center gap-2 text-[11px] text-ink-muted">
              <StatusDot tone="success" pulse /> conectado
            </span>
          </CardContent>
        </Card>
      </section>

      <section>
        <SectionHeading title="Campos e controles" description="Contorno visível, foco vermelho neon, estados definidos." />
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="ds-name">Nome</Label>
              <Input id="ds-name" placeholder="Nome do provedor" />
              <FieldHint>Rótulos em caixa alta, dica em cinza.</FieldHint>
            </div>
            <div>
              <Label htmlFor="ds-select">Período</Label>
              <Select id="ds-select" defaultValue="7d">
                <option value="today">Hoje</option>
                <option value="7d">7 dias</option>
                <option value="30d">30 dias</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="ds-note">Observações</Label>
              <Textarea id="ds-note" placeholder="Notas de contexto" />
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={switchOn} onCheckedChange={setSwitchOn} aria-label="Exemplo" />
              <span className="text-[12px] font-bold text-ink-soft">Interruptor {switchOn ? "ligado" : "desligado"}</span>
            </div>
            <div className="flex items-center gap-2">
              <InfoTip content="Dica com tooltip escuro de alto contraste." />
              <span className="text-[12px] text-ink-muted">Passa o mouse no ícone</span>
            </div>
          </CardContent>
        </Card>
      </section>

      <section>
        <SectionHeading title="Cards de métricas" description="Superfícies neutras; o detalhe de cor segue o significado do dado, não a marca." />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard label="Provedores" value="12/14" icon={Network} tone="info" hint="Instância local" side="Conexões reais" />
          <StatCard label="Tokens" value="3,4 M" icon={Zap} tone="accent" hint="Entrada + saída" side="Hoje: 210 mil" />
          <StatCard label="Cotas" value="18" icon={Gauge} tone="warning" hint="7 oficiais" side="2 em atenção" />
          <StatCard label="Alertas" value="4" icon={Bell} tone="danger" hint="Requer atenção" side="1 crítico" />
          <StatCard label="Agentes" value="3" icon={Bot} tone="spark" hint="Sessões ativas" side="Reais" />
          <StatCard label="Conquistas" value="9" icon={Sparkles} tone="success" hint="Marcos atingidos" side="Novos esta semana" />
        </div>
      </section>

      <section>
        <SectionHeading
          title="Gráficos circulares"
          description="Verde para saudável, âmbar para atenção, vermelho para crítico e cinza para indisponível. A marca vermelha fica reservada a ações e destaques."
        />
        <Card>
          <CardContent className="flex flex-wrap items-center gap-6">
            <RadialGauge value={82} state="healthy" centerSub="oficial" label="Saudável" />
            <RadialGauge value={74} state="warning" centerSub="estimado" label="Atenção" />
            <RadialGauge value={96} state="critical" centerSub="manual" label="Crítico" />
            <RadialGauge value={undefined} state="unknown" centerSub="sem dado" label="Indisponível" />
          </CardContent>
        </Card>
      </section>

      <section>
        <SectionHeading title="Barras de progresso" description="Preenchimento chapado, trilha neutra visível." />
        <Card>
          <CardContent className="space-y-3">
            <Progress value={78} tone="accent" />
            <Progress value={64} tone="success" />
            <Progress value={52} tone="warning" />
            <Progress value={31} tone="info" />
            <Progress value={18} tone="danger" />
            <Progress tone="spark" indeterminate />
          </CardContent>
        </Card>
      </section>

      <section>
        <SectionHeading title="Movimento e estados" description="Suave e discreto. Respeita prefers-reduced-motion." />
        <Card>
          <CardContent className="flex flex-wrap items-center gap-6">
            <div className="celebrate-pop grid h-14 w-14 place-items-center rounded-2xl border border-accent/35 bg-accent/10 text-accent">
              <CircleCheck className="h-6 w-6" />
            </div>
            <div className="sway grid h-14 w-14 place-items-center rounded-2xl border border-warning-fill/40 bg-warning-fill/12 text-warning">
              <Sparkles className="h-6 w-6" />
            </div>
            <div className="grid h-14 w-14 place-items-center rounded-2xl border border-clay-fill/40 bg-clay-fill/12 text-danger">
              <CircleAlert className="h-6 w-6" />
            </div>
            <div className="min-w-[240px] flex-1">
              <EmptyStrip
                icon={CircleHelp}
                title="Estado vazio de exemplo"
                description="Ilustração própria, título curto e orientação objetiva."
              />
            </div>
          </CardContent>
        </Card>
      </section>

      <section>
        <SectionHeading title="Modais, menus e ícones" description="Diálogos com contorno fino e ícones Lucide contextualizados." />
        <Card>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="primary">
                  <Palette className="h-4 w-4" /> Abrir modal
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Confirmação</DialogTitle>
                  <DialogDescription>Modais usam fundo elevado, contorno fino e sombra discreta.</DialogDescription>
                </DialogHeader>
                <DialogBody className="text-[13px] text-ink-muted">
                  Os botões de ação ficam no rodapé, com hierarquia clara entre secundário e primário.
                </DialogBody>
                <DialogFooter>
                  <Button variant="secondary">Cancelar</Button>
                  <Button variant="primary">Confirmar</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <div className="flex items-center gap-2 text-ink-muted">
              {[Network, Gauge, Bot, Bell, Sparkles, Zap, Palette].map((Icon, index) => (
                <span key={index} className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-panel">
                  <Icon className="h-4 w-4" />
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      </section>

      <section>
        <SectionHeading title="Acessibilidade" description="Contraste, foco visível e estado nunca apenas por cor." />
        <Card>
          <CardContent className="grid gap-3 text-[12px] leading-relaxed text-ink-muted sm:grid-cols-2">
            <p>
              O anel de foco é sempre o vermelho neon (<span className="font-mono text-[11px] text-ink-soft">ring-focus</span>),
              visível nos dois temas e navegável por teclado.
            </p>
            <p>
              Texto sobre vermelho usa branco no tema claro e preto no tema escuro, mantendo o contraste AA. Estados são
              sempre acompanhados de ícone e rótulo.
            </p>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function Swatch({ token, value, label, text }: { token: string; value: string; label: string; text?: string }) {
  return (
    <div className="surface-card overflow-hidden">
      <div className="flex h-16 items-end justify-end p-2" style={{ background: value, color: text ?? "#FFFFFF" }}>
        <span className="text-[10px] font-bold">{value}</span>
      </div>
      <div className="border-t border-line px-3 py-2">
        <div className="text-[11px] font-bold text-ink">{label}</div>
        <div className="font-mono text-[10px] text-ink-faint">{token}</div>
      </div>
    </div>
  );
}
