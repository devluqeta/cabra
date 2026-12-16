import { useMemo, useState } from "react";
import { Check, Eye, EyeOff, Monitor, MousePointer2, Settings2, Sparkles, Star } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, SectionHeading } from "@/components/common/page-header";
import { Mascot, MASCOTS, mascotById, stateLabel } from "@/components/mascots/mascots";
import { CabraMascot } from "@/components/brand/cabra-mark";
import { useBootstrap, useWorkspace } from "@/hooks/use-api";
import { useAsyncAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { qk } from "@/lib/query";
import { cn } from "@/lib/utils";
import type { DeepPartial, MascotId, MascotSettings, MascotState } from "@shared/types";

const STATE_PREVIEWS: MascotState[] = ["idle", "working", "thinking", "waiting", "celebrating", "error", "sleeping"];

export function MascotsPage() {
  const bootstrap = useBootstrap();
  const workspace = useWorkspace();
  const settings = bootstrap.data?.settings;
  const mascots = settings?.mascots;
  const queryClient = useQueryClient();
  const { run, pendingKey } = useAsyncAction();
  const [previewState, setPreviewState] = useState<MascotState>("idle");

  const roles = useMemo(() => {
    const map = new Map<string, string>();
    for (const node of [...(workspace.data?.active ?? []), ...(workspace.data?.recent ?? [])]) {
      map.set(node.roleSlug, node.role);
    }
    if (!map.size) {
      map.set("main", "Agente Principal");
      map.set("frontend", "Agente Frontend");
      map.set("backend", "Agente Backend");
      map.set("tests", "Agente de Testes");
      map.set("research", "Agente de Pesquisa");
    }
    return [...map.entries()].map(([slug, label]) => ({ slug, label }));
  }, [workspace.data]);

  if (!mascots) return null;

  async function update(patch: DeepPartial<MascotSettings>, key: string) {
    const result = await run(key, () => api.updateSettings({ mascots: patch }));
    if (result) await queryClient.invalidateQueries({ queryKey: qk.bootstrap });
  }

  const primary = mascotById(mascots.primary);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Personagens originais"
        title="Mascotes"
        subtitle="Escolha um companheiro para o Cabra. Os mascotes reagem ao estado real das suas sessões — trabalhando, pensando, ociosos ou em erro — sem consumir recursos pesados."
        actions={
          <div className="flex items-center gap-2">
            <Badge variant={mascots.enabled ? "success" : "neutral"} dot>
              {mascots.enabled ? "ativos" : "desativados"}
            </Badge>
            <Button variant="ghost" size="sm" onClick={() => void update({ enabled: !mascots.enabled }, "enabled")} loading={pendingKey === "enabled"}>
              {mascots.enabled ? "Desativar" : "Ativar"}
            </Button>
          </div>
        }
      />

      <Card className="overflow-hidden border-accent/25">
        <CardContent className="grid gap-6 pt-5 lg:grid-cols-[240px_minmax(0,1fr)]">
          <div className="relative grid place-items-center overflow-hidden rounded-2xl border border-line bg-panel p-4">
            <CabraMascot state={previewState} size={168} animate={mascots.animations} />
          </div>
          <div className="flex min-w-0 flex-col justify-center">
            <div className="flex items-center gap-2">
              <Badge variant="accent">Mascote oficial</Badge>
              <span className="text-[11px] text-ink-faint">identidade do produto</span>
            </div>
            <h3 className="mt-2 font-display text-2xl font-extrabold tracking-[-0.02em] text-ink">Cabra</h3>
            <p className="mt-1.5 max-w-prose text-[12px] leading-relaxed text-ink-muted">
              A cabra de corpo inteiro que dá nome e rosto ao aplicativo: de perfil, olhando para a direita, sobre fundo
              vermelho sólido — chifres, barba, coleira e patas visíveis. Ela aparece de forma contextual no onboarding,
              nos estados vazios e nas notificações importantes — sempre reagindo a sinais reais, sem competir com os
              demais mascotes.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {STATE_PREVIEWS.map((state) => (
                <button
                  key={`cabra-${state}`}
                  type="button"
                  onClick={() => setPreviewState(state)}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[10px] transition-colors",
                    previewState === state ? "border-accent/50 bg-accent/12 text-accent" : "border-line text-ink-faint hover:text-ink-soft",
                  )}
                >
                  {stateLabel(state)}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Mascote principal</CardTitle>
            <Badge variant="accent">{primary.name}</Badge>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="relative overflow-hidden rounded-2xl border border-line bg-panel p-6">
              <div className="flex flex-col items-center gap-3">
                <Mascot id={mascots.primary} state={previewState} size={156} animate={mascots.animations} />
                <div className="text-center">
                  <div className="text-[13px] font-medium text-ink">{primary.name}</div>
                  <div className="text-[11px] text-ink-muted">{primary.tagline}</div>
                  <div className="mt-1 text-[10px] text-ink-faint">estado: {stateLabel(previewState)}</div>
                </div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {STATE_PREVIEWS.map((state) => (
                <button
                  key={state}
                  type="button"
                  onClick={() => setPreviewState(state)}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[10px] transition-colors",
                    previewState === state ? "border-accent/50 bg-accent/12 text-accent" : "border-line text-ink-faint hover:text-ink-soft",
                  )}
                >
                  {stateLabel(state)}
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-3 border-t border-line/70 pt-4">
              <Segmented
                label="Tamanho"
                options={[
                  { value: "sm", label: "Pequeno" },
                  { value: "md", label: "Médio" },
                  { value: "lg", label: "Grande" },
                ]}
                value={mascots.size}
                onChange={(value) => void update({ size: value as MascotSettings["size"] }, "size")}
              />
              <Toggle
                label="Animações"
                description="Movimentos suaves; pausados quando reduzir movimento está ativo no sistema."
                checked={mascots.animations}
                onChange={(checked) => void update({ animations: checked }, "animations")}
              />
              <Toggle
                label="Mascote flutuante"
                description="Sobreposição arrastável dentro do aplicativo, com opacidade e tamanho configuráveis."
                checked={mascots.floating}
                onChange={(checked) => void update({ floating: checked }, "floating")}
              />
              <Toggle
                label="Sorteio entre favoritos"
                description="Alterna o mascote principal entre os favoritos a cada associação."
                checked={mascots.randomizeAmongFavorites}
                onChange={(checked) => void update({ randomizeAmongFavorites: checked }, "randomize")}
              />
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-ink-soft">Opacidade do flutuante</span>
                  <span className="text-ink-faint tabular">{mascots.opacity}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={5}
                  value={mascots.opacity}
                  onChange={(event) => void update({ opacity: Number(event.target.value) }, "opacity")}
                  className="w-full accent-accent"
                  aria-label="Opacidade do mascote flutuante"
                />
              </div>
              {mascots.floating ? (
                <div className="flex items-center justify-between rounded-lg border border-line bg-panel px-3 py-2 text-[10px] text-ink-faint">
                  <span className="inline-flex items-center gap-1.5">
                    <MousePointer2 className="h-3 w-3" /> Arraste o mascote flutuante para reposicionar.
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => void update({ hidden: !mascots.hidden }, "hidden")}>
                    {mascots.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    {mascots.hidden ? "Mostrar" : "Ocultar"}
                  </Button>
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Biblioteca</CardTitle>
              <div className="mt-1 text-[11px] text-ink-muted">Personagens originais vetoriais, sem dependências externas.</div>
            </div>
            <Badge variant="outline">{MASCOTS.length} mascotes</Badge>
          </CardHeader>
          <CardContent className="pt-3">
            <div className="grid gap-2.5 sm:grid-cols-2">
              {MASCOTS.map((definition) => {
                const active = mascots.primary === definition.id;
                const favorite = mascots.favorites.includes(definition.id);
                return (
                  <div
                    key={definition.id}
                    className={cn(
                      "group relative rounded-xl border p-3 transition-colors",
                      active ? "border-accent/40 bg-accent/[0.06]" : "border-line bg-panel hover:border-line-strong",
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-ink/[0.06]">
                        <Mascot id={definition.id} size={58} animate={mascots.animations} state={active ? previewState : "idle"} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[12px] font-medium text-ink-soft">{definition.name}</span>
                          {active ? <Check className="h-3 w-3 shrink-0 text-accent" /> : null}
                        </div>
                        <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-ink-faint">{definition.tagline}</div>
                        <div className="mt-2 flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant={active ? "secondary" : "ghost"}
                            onClick={() => void update({ primary: definition.id }, `primary-${definition.id}`)}
                            loading={pendingKey === `primary-${definition.id}`}
                          >
                            {active ? "Principal" : "Usar"}
                          </Button>
                          <button
                            type="button"
                            onClick={() =>
                              void update(
                                {
                                  favorites: favorite
                                    ? mascots.favorites.filter((id) => id !== definition.id)
                                    : [...mascots.favorites, definition.id].slice(0, 8),
                                },
                                `fav-${definition.id}`,
                              )
                            }
                            className={cn("grid h-7 w-7 place-items-center rounded-md hover:bg-ink/[0.05]", favorite ? "text-warning" : "text-ink-faint")}
                            aria-label={favorite ? "Remover dos favoritos" : "Adicionar aos favoritos"}
                          >
                            <Star className={cn("h-3.5 w-3.5", favorite && "fill-current")} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      <section>
        <SectionHeading
          title="Mascotes por agente"
          description="Cada agente identificado em sessões reais pode ter seu próprio mascote. Sem atividade, os agentes padrão são sugeridos."
          actions={<Badge variant="outline" className="gap-1"><Settings2 className="h-3 w-3" /> por papel</Badge>}
        />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {roles.map((role) => {
            const assigned = mascots.roleAssignments[role.slug];
            return (
              <Card key={role.slug}>
                <CardContent className="flex items-center gap-3 pt-4">
                  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl border border-line bg-ink/[0.06]">
                    <Mascot id={assigned ?? mascots.primary} size={46} animate={mascots.animations} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-medium text-ink-soft">{role.label}</div>
                    <div className="mt-0.5 text-[10px] text-ink-faint">{assigned ? mascotById(assigned).name : "usa o principal"}</div>
                    <select
                      value={assigned ?? ""}
                      onChange={(event) =>
                        void update(
                          {
                            roleAssignments: {
                              ...mascots.roleAssignments,
                              [role.slug]: (event.target.value || mascots.primary) as MascotId,
                            },
                          },
                          `role-${role.slug}`,
                        )
                      }
                      className="mt-2 w-full rounded-md border border-line bg-panel px-2 py-1 text-[11px] text-ink-soft outline-none focus:border-accent"
                      aria-label={`Mascote para ${role.label}`}
                    >
                      <option value="">Usar principal ({primary.name})</option>
                      {MASCOTS.map((definition) => (
                        <option key={definition.id} value={definition.id}>
                          {definition.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Como os estados são acionados</CardTitle>
            <div className="mt-1 text-[11px] text-ink-muted">Somente sinais reais do OpenCode mudam o estado do mascote.</div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-2 pt-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Sparkles, label: "Trabalhando", detail: "Sessão ativa ou evento de uso em tempo real." },
            { icon: Monitor, label: "Ocioso", detail: "Nenhuma sessão em execução no momento." },
            { icon: EyeOff, label: "Dormindo", detail: "Monitoramento pausado pelo usuário." },
            { icon: Check, label: "Comemorando", detail: "Tarefa concluída no histórico observado." },
          ].map((item) => (
            <div key={item.label} className="rounded-lg border border-line/70 bg-ink/[0.015] px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-soft">
                <item.icon className="h-3.5 w-3.5 text-accent" /> {item.label}
              </div>
              <div className="mt-1 text-[10px] leading-relaxed text-ink-faint">{item.detail}</div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function Segmented({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[11px] text-ink-soft">{label}</span>
      <div className="flex items-center gap-0.5 rounded-[8px] border border-line bg-panel p-0.5">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={value === option.value}
            className={cn(
              "h-6 rounded-[6px] px-2 text-[10px] font-medium transition-colors",
              value === option.value ? "bg-accent/12 text-accent" : "text-ink-faint hover:text-ink-soft",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-ink-soft">{label}</div>
        <div className="mt-0.5 text-[10px] leading-relaxed text-ink-faint">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 h-5 w-9 shrink-0 rounded-full border transition-colors",
          checked ? "border-accent/40 bg-accent/30" : "border-line bg-ink/[0.04]",
        )}
      >
        <span className={cn("absolute top-0.5 h-3.5 w-3.5 rounded-full bg-ink transition-all", checked ? "left-[18px]" : "left-0.5")} />
      </button>
    </div>
  );
}