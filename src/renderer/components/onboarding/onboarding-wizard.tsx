import { useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  Database,
  KeyRound,
  Loader2,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { CredentialScan, SyncSummary } from "@shared/types";
import { ProviderAvatar } from "@/components/common/provider-avatar";
import { CabraMascot } from "@/components/brand/cabra-mark";
import { api } from "@/lib/api";
import { qk } from "@/lib/query";
import { cn, errorMessage } from "@/lib/utils";
import { useUiStore } from "@/store/ui";

type Phase = "loading" | "ready" | "importing" | "done" | "error";

export function OnboardingWizard({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const [phase, setPhase] = useState<Phase>("loading");
  const [scan, setScan] = useState<CredentialScan | null>(null);
  const [summary, setSummary] = useState<SyncSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rescanning, setRescanning] = useState(false);

  async function rescan() {
    setRescanning(true);
    try {
      const next = await api.scanCredentials();
      setScan(next);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setRescanning(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    setPhase("loading");
    api
      .getOnboarding()
      .then((data) => {
        if (cancelled) return;
        setScan(data.scan);
        setPhase("ready");
      })
      .catch((reason) => {
        if (cancelled) return;
        setError(errorMessage(reason));
        setPhase("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function finish(action: "import" | "later") {
    setPhase(action === "import" ? "importing" : "loading");
    setError(null);
    try {
      const result = await api.completeOnboarding(action);
      setSummary(result);
      await queryClient.invalidateQueries();
      await queryClient.refetchQueries({ queryKey: qk.bootstrap });
      setPhase("done");
      if (action === "import") {
        pushToast({
          kind: result.ok ? "success" : "warning",
          title: "Configuração concluída",
          message: result.message,
        });
      }
      onClose();
    } catch (reason) {
      setError(errorMessage(reason));
      setPhase("error");
    }
  }

  const importable = useMemo(
    () => (scan?.credentials ?? []).filter((credential) => credential.importable),
    [scan],
  );
  const notImportable = (scan?.credentials.length ?? 0) - importable.length;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-night/75 p-4">
      <div className="relative w-full max-w-3xl overflow-hidden rounded-2xl border border-line-strong bg-surface">
        <div className="flex h-1.5 w-full">
          <span className="flex-1 bg-red-neon" />
          <span className="flex-1 bg-accent" />
          <span className="flex-1 bg-accent-dim" />
          <span className="flex-1 bg-red-dark" />
        </div>

        <div className="relative max-h-[88vh] overflow-y-auto scrollbar-thin p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-accent/30 bg-accent/10">
                <CabraMascot state="celebrating" size={40} animate />
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-accent-soft/80">Cabra · AI Control Center</div>
                <h2 className="font-display text-[24px] font-semibold leading-tight tracking-[-0.03em] text-ink">
                  Bem-vindo ao seu centro de controle
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void finish("later")}
              className="grid h-8 w-8 place-items-center rounded-md text-ink-faint transition-colors hover:bg-ink/[0.05] hover:text-ink"
              aria-label="Configurar depois"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-4 max-w-2xl text-[13px] leading-relaxed text-ink-muted">
            Vamos detectar sua instalação do OpenCode e mostrar o que está disponível. Nada é importado sem a sua
            autorização explícita e nenhuma chave é exibida na tela.
          </p>

          {phase === "loading" ? <LoadingState /> : null}
          {phase === "error" ? (
            <div className="mt-6 rounded-xl border border-danger/25 bg-danger/[0.06] px-4 py-3 text-[12px] text-danger">
              <TriangleAlert className="mr-1.5 inline h-4 w-4" />
              {error ?? "Não foi possível concluir a detecção."}
            </div>
          ) : null}

          {scan && phase !== "loading" && phase !== "error" ? (
            <>
              <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
                <DetectionRow
                  icon={PlugZap}
                  label="OpenCode Desktop"
                  value={scan.openCode.installed ? "instalado" : "não detectado"}
                  tone={scan.openCode.installed ? "success" : "warning"}
                />
                <DetectionRow
                  icon={Database}
                  label="API local"
                  value={scan.openCode.apiAvailable ? "disponível" : "offline"}
                  tone={scan.openCode.apiAvailable ? "success" : "warning"}
                />
                <DetectionRow icon={KeyRound} label="Credenciais disponíveis" value={String(importable.length)} tone={importable.length ? "success" : "neutral"} />
                <DetectionRow icon={BadgeCheck} label="Modelos disponíveis" value={String(scan.openCode.models)} tone="neutral" />
              </div>

              <div className="mt-5 rounded-xl border border-line bg-ink/[0.015] p-4">
                <div className="mb-2 flex items-center justify-between">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">Fontes consultadas</div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void rescan()}
                      disabled={rescanning}
                      className="inline-flex items-center gap-1 text-[10px] text-ink-faint transition-colors hover:text-ink-soft disabled:opacity-50"
                    >
                      <RefreshCw className={cn("h-3 w-3", rescanning && "animate-spin")} />
                      Verificar novamente
                    </button>
                    <Badge variant="outline" className="px-1.5 py-0 text-[9px]">
                      somente leitura
                    </Badge>
                  </div>
                </div>
                <div className="space-y-1.5">
                  {scan.sources.map((source) => (
                    <div key={source.id} className="flex items-start gap-2 text-[11px]">
                      {source.available ? (
                        <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                      ) : (
                        <CircleDashed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-faint" />
                      )}
                      <div className="min-w-0">
                        <span className="text-ink-soft">{source.label}</span>
                        <span className="ml-1.5 text-ink-faint">{source.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {importable.length ? (
                <div className="mt-5">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
                    Credenciais prontas para importar
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {importable.slice(0, 8).map((credential) => (
                      <div key={credential.id} className="flex items-center gap-2.5 rounded-lg border border-line bg-ink/[0.02] px-3 py-2">
                        <ProviderAvatar providerID={credential.providerID} name={credential.providerName} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] font-medium text-ink-soft">{credential.providerName}</div>
                          <div className="truncate font-mono text-[10px] text-ink-faint">{credential.masked}</div>
                        </div>
                        <Badge variant={credential.alreadyImported ? "info" : "success"} className="px-1.5 py-0 text-[9px]">
                          {credential.changed ? "alterada" : credential.alreadyImported ? "existente" : "nova"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mt-5 rounded-xl border border-warning/20 bg-warning/[0.05] px-4 py-3 text-[12px] text-warning">
                  Nenhuma credencial importável foi encontrada. Abra o OpenCode Desktop, ou configure provedores nele, e
                  use “Atualizar e importar” mais tarde.
                </div>
              )}

              {notImportable > 0 ? (
                <div className="mt-2 text-[10px] text-ink-faint">
                  {notImportable} credencial(is) de provedores sem adaptador de cota foram identificadas e permanecem
                  intactas no OpenCode; elas não são importadas.
                </div>
              ) : null}

              <div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-1.5 text-[10px] text-ink-faint">
                  <ShieldCheck className="h-3.5 w-3.5 text-success" />
                  Cofre protegido por DPAPI do Windows. Sem envio para servidores externos.
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button variant="ghost" onClick={() => void finish("later")} disabled={phase === "importing"}>
                    Configurar depois
                  </Button>
                  <Button
                    onClick={() => void finish("import")}
                    disabled={phase === "importing" || importable.length === 0}
                  >
                    {phase === "importing" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                    Importar minhas credenciais
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </>
          ) : null}

          {summary ? <ResultState summary={summary} /> : null}
        </div>
      </div>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="mt-8 flex flex-col items-center justify-center gap-3 py-10 text-center">
      <Loader2 className="h-7 w-7 animate-spin text-accent-soft" />
      <div className="text-[12px] text-ink-muted">Detectando instalação, provedores, modelos e credenciais…</div>
      <div className="text-[10px] text-ink-faint">Nenhuma chave é lida para exibição e nada é gravado neste momento.</div>
    </div>
  );
}

function ResultState({ summary }: { summary: SyncSummary }) {
  return (
    <div className="mt-5 rounded-xl border border-success/20 bg-success/[0.04] p-4">
      <div className="flex items-center gap-2 text-[12px] font-medium text-success">
        <CircleCheck className="h-4 w-4" /> {summary.message}
      </div>
      {summary.outcomes.length ? (
        <div className="mt-2 space-y-1">
          {summary.outcomes.slice(0, 10).map((outcome, index) => (
            <div key={`${outcome.providerID}-${index}`} className="flex items-center gap-2 text-[11px]">
              <span className={cn("h-1.5 w-1.5 rounded-full", outcome.status === "failed" ? "bg-danger" : "bg-success")} />
              <span className="text-ink-soft">{outcome.providerName}</span>
              <span className="text-ink-faint">— {outcome.message}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function DetectionRow({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof PlugZap;
  label: string;
  value: string;
  tone: "success" | "warning" | "neutral";
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-line bg-ink/[0.015] px-3 py-2.5">
      <span
        className={cn(
          "grid h-7 w-7 shrink-0 place-items-center rounded-lg border",
          tone === "success"
            ? "border-success/25 bg-success/10 text-success"
            : tone === "warning"
              ? "border-warning/25 bg-warning/10 text-warning"
              : "border-line bg-ink/[0.03] text-ink-muted",
        )}
      >
        <Icon className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0">
        <div className="truncate text-[10px] uppercase tracking-[0.1em] text-ink-faint">{label}</div>
        <div className="truncate text-[12px] font-medium text-ink-soft">{value}</div>
      </div>
    </div>
  );
}