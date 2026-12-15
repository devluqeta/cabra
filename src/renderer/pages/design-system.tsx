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
  Sun,
  TriangleAlert,
  Zap,
} from "lucide-react";
import { PageHeader, SectionHeading } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { CabraMark } from "@/components/brand/cabra-mark";
import { cn } from "@/lib/utils";

const FIXED_PALETTE: Array<{ token: string; value: string; label: string; text?: string }> = [
  { token: "green", value: "#00A859", label: "Verde brasileiro" },
  { token: "anxious", value: "#58CC02", label: "Verde ansioso" },
  { token: "light-green", value: "#D7FFB8", label: "Verde claro", text: "#4B4B4B" },
  { token: "leaf", value: "#A5ED6E", label: "Verde folha", text: "#4B4B4B" },
  { token: "sun", value: "#FFD400", label: "Amarelo brasileiro", text: "#4B4B4B" },
  { token: "blue", value: "#0064D0", label: "Azul brasileiro" },
  { token: "spark", value: "#1CB0F6", label: "Azul faísca", text: "#4B4B4B" },
  { token: "clay", value: "#B85E46", label: "Vermelho-terroso" },
  { token: "night", value: "#000437", label: "Tinta da noite" },
  { token: "pencil", value: "#777777", label: "Cinza lápis" },
  { token: "charcoal", value: "#4B4B4B", label: "Cinza principal" },
  { token: "outline", value: "#AFAFAF", label: "Contorno", text: "#4B4B4B" },
  { token: "paper", value: "#F6F4EE", label: "Papel quente", text: "#4B4B4B" },
  { token: "white", value: "#FFFFFF", label: "Branco", text: "#4B4B4B" },
];

const SEMANTIC_SWATCHES = [
  { cls: "bg-canvas", label: "canvas" },
  { cls: "bg-surface", label: "surface" },
  { cls: "bg-panel", label: "panel" },
  { cls: "bg-elevated", label: "elevated" },
  { cls: "bg-raised", label: "raised" },
  { cls: "bg-accent", label: "accent" },
  { cls: "bg-accent-soft", label: "accent-soft" },
  { cls: "bg-success", label: "success" },
  { cls: "bg-info", label: "info" },
  { cls: "bg-spark", label: "spark" },
  { cls: "bg-warning-fill", label: "warning-fill" },
  { cls: "bg-clay-fill", label: "clay-fill" },
  { cls: "bg-night", label: "night" },
];

const CHART_SWATCHES = [
  "bg-chart-1",
  "bg-chart-2",
  "bg-chart-3",
  "bg-chart-4",
  "bg-chart-5",
  "bg-chart-6",
];

export function DesignSystemPage() {
  const [switchOn, setSwitchOn] = useState(true);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Referência viva"
        title="Design System"
        subtitle="Todos os tokens, componentes, estados e cores do Cabra em um único lugar. Use esta tela para validar qualquer alteração visual nos temas claro e escuro."
      />

      {/* Faixa de destaque — tinta da noite */}
      <div className="brand-band flex flex-wrap items-center gap-3 p-4">
        <CabraMark size={42} />
        <div>
          <div className="text-[13px] font-extrabold">CABRA · Tecnologia brasileira</div>
          <div className="text-[10px] font-medium text-white/70">
            Verde · amarelo · azul · branco · vermelho-terroso em equilíbrio
          </div>
        </div>
      </div>

      <section>
        <SectionHeading title="Paleta brasileira" description="Cores fixas da marca, centralizadas em tokens." />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {FIXED_PALETTE.map((color) => (
            <div key={color.token} className="surface-card overflow-hidden">
              <div
                className="flex h-16 items-end justify-end p-2"
                style={{ background: color.value, color: color.text ?? "#FFFFFF" }}
              >
                <span className="text-[10px] font-bold">#{color.value.slice(1)}</span>
              </div>
              <div className="border-t-2 border-line px-3 py-2">
                <div className="text-[11px] font-bold text-ink">{color.label}</div>
                <div className="font-mono text-[10px] text-ink-faint">{color.token}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionHeading title="Tokens semânticos" description="Reagem automaticamente ao tema claro/escuro." />
        <div className="surface-card grid grid-cols-3 gap-2 p-3 sm:grid-cols-5 lg:grid-cols-7">
          {SEMANTIC_SWATCHES.map((item) => (
            <div key={item.cls} className="flex flex-col gap-1.5">
              <span className={cn("h-10 rounded-lg border-2 border-line-strong", item.cls)} />
              <span className="text-[9px] font-bold text-ink-muted">{item.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionHeading title="Paleta de gráficos" description="Séries sempre distinguíveis, nos dois temas." />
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
              Corpo de texto 13/500. Texto corrido neutro, com destaque verde apenas em títulos e números.
            </p>
            <p className="font-display text-[24px] font-extrabold tabular text-ink">1.234.567 tokens</p>
          </CardContent>
        </Card>
      </section>

      <section>
        <SectionHeading title="Botões" description="Adesivos com contorno de 2 px e afundamento no clique." />
        <Card>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Button variant="primary">Primário</Button>
            <Button variant="success">
              <CircleCheck className="h-4 w-4" /> Sucesso
            </Button>
            <Button variant="warning">Atenção</Button>
            <Button variant="outline">Contorno azul</Button>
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
        <SectionHeading title="Badges e estados" description="Sempre cor + ícone + texto." />
        <Card>
          <CardContent className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral">neutro</Badge>
            <Badge variant="accent" dot>
              verde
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
              faísca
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
        <SectionHeading title="Campos e controles" description="Contorno visível, foco azul, estados definidos." />
        <Card>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="ds-name">Nome</Label>
              <Input id="ds-name" placeholder="Nome do provedor" />
              <FieldHint>Rótulos em caixa alta, dica em cinza lápis.</FieldHint>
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
              <InfoTip content="Dica com tooltip de contraste, em tinta da noite." />
              <span className="text-[12px] text-ink-muted">Passa o mouse no ícone</span>
            </div>
          </CardContent>
        </Card>
      </section>

      <section>
        <SectionHeading title="Cards de métricas" description="Cada grupo de informação com seu tom." />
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
        <SectionHeading title="Gráficos circulares" description="Verde, amarelo e terroso por estado; azul para indisponível." />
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
        <SectionHeading title="Barras de progresso" description="Preenchimento chapado, trilha visível." />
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
        <SectionHeading title="Movimento e estados" description="Alegre, mas não infantil. Respeita reduced-motion." />
        <Card>
          <CardContent className="flex flex-wrap items-center gap-6">
            <div className="celebrate-pop grid h-14 w-14 place-items-center rounded-2xl border-2 border-success/45 bg-success/14 text-success">
              <CircleCheck className="h-6 w-6" />
            </div>
            <div className="sway grid h-14 w-14 place-items-center rounded-2xl border-2 border-warning-fill/70 bg-warning-fill/20 text-warning">
              <Sun className="h-6 w-6" />
            </div>
            <div className="grid h-14 w-14 place-items-center rounded-2xl border-2 border-clay-fill/50 bg-clay-fill/16 text-danger">
              <TriangleAlert className="h-6 w-6" />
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
        <SectionHeading title="Modais, menus e ícones" description="Diálogos chapados e ícones Lucide contextualizados." />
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
                  <DialogDescription>Modais usam tinta da noite no fundo e contorno de 2 px.</DialogDescription>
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
              {[Network, Gauge, Bot, Bell, Sparkles, Zap, Sun, Palette].map((Icon, index) => (
                <span key={index} className="grid h-9 w-9 place-items-center rounded-xl border-2 border-line bg-panel">
                  <Icon className="h-4 w-4" />
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
