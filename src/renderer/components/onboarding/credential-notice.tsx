import { useState } from "react";
import { CircleCheck, KeyRound, Loader2, TriangleAlert, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/utils";
import { useUiStore } from "@/store/ui";

export function CredentialNotice({
  newCount,
  changedCount,
}: {
  newCount: number;
  changedCount: number;
}) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((state) => state.pushToast);
  const [hidden, setHidden] = useState(false);
  const [dontShow, setDontShow] = useState(false);
  const [busy, setBusy] = useState(false);

  if (hidden || (!newCount && !changedCount)) return null;

  async function importNow() {
    setBusy(true);
    try {
      const result = await api.importCredentials();
      pushToast({
        kind: result.ok ? "success" : "warning",
        title: "Importação de credenciais",
        message: result.message,
      });
      if (dontShow) await api.dismissCredentialNotice(true);
      await queryClient.invalidateQueries();
      setHidden(true);
    } catch (error) {
      pushToast({ kind: "error", title: "Falha na importação", message: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  async function later() {
    if (dontShow) {
      try {
        await api.dismissCredentialNotice(true);
        pushToast({ kind: "info", title: "Notificação desativada", message: "Você ainda pode importar manualmente em Configurações ou pela barra superior." });
      } catch (error) {
        pushToast({ kind: "error", title: "Não foi possível atualizar a preferência", message: errorMessage(error) });
      }
    }
    setHidden(true);
  }

  return (
    <div className="mb-4 overflow-hidden rounded-xl border border-accent/25 bg-accent/[0.05]">
      <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-accent/30 bg-accent/10 text-accent">
            {newCount || changedCount ? <KeyRound className="h-3.5 w-3.5" /> : <CircleCheck className="h-3.5 w-3.5" />}
          </span>
          <div className="min-w-0">
            <div className="text-[12px] font-medium text-ink">Novas credenciais encontradas</div>
            <div className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
              Detectamos alterações na configuração do OpenCode: {newCount} nova(s) e {changedCount} alterada(s).
              Deseja importar agora? As chaves nunca são exibidas e o cofre usa DPAPI.
            </div>
            <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-[10px] text-ink-faint">
              <input
                type="checkbox"
                checked={dontShow}
                onChange={(event) => setDontShow(event.target.checked)}
                className="h-3 w-3 rounded border-line bg-transparent accent-accent"
              />
              Não mostrar novamente esta notificação
            </label>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button size="sm" onClick={() => void importNow()} disabled={busy}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
            Importar agora
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void later()} disabled={busy}>
            Agora não
          </Button>
          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setHidden(true)}
            className="grid h-7 w-7 place-items-center rounded-md text-ink-faint hover:bg-ink/[0.05] hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {newCount > 99 ? (
        <div className="flex items-center gap-1.5 border-t border-accent/20 px-4 py-1.5 text-[10px] text-warning">
          <TriangleAlert className="h-3 w-3" /> Muitas credenciais detectadas; revise em Configurações antes de importar.
        </div>
      ) : null}
    </div>
  );
}