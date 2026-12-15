import { useState } from "react";
import { Check, Eye, EyeOff, KeyRound, LoaderCircle, Lock, RefreshCw, ShieldCheck, ShieldAlert, Trash2, Unplug, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/input";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { useAsyncAction } from "@/hooks/use-action";
import { useBootstrap } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useUiStore } from "@/store/ui";
import { errorMessage } from "@/lib/utils";
import type { CredentialTestResult, OpenCodeCredentialOption, ProviderDetail } from "@shared/types";

export function CredentialCard({ provider }: { provider: ProviderDetail }) {
  const { data: bootstrap } = useBootstrap();
  const { run, pendingKey } = useAsyncAction();
  const pushToast = useUiStore((state) => state.pushToast);
  const [secret, setSecret] = useState("");
  const [label, setLabel] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [testResult, setTestResult] = useState<CredentialTestResult | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const encryptionAvailable = bootstrap?.system.encryptionAvailable ?? false;
  const credential = provider.credential;

  async function saveSecret() {
    if (secret.trim().length < 8) {
      pushToast({ kind: "error", title: "Credencial curta demais", message: "Informe a chave completa fornecida pelo provedor." });
      return;
    }
    const result = await run("save-secret", () => api.saveCredential(provider.id, secret.trim(), label.trim() || undefined));
    if (result && "ok" in result && result.ok) {
      setSecret("");
      setLabel("");
      setShowSecret(false);
      setTestResult(null);
    }
  }

  async function test() {
    const result = await run("test-credential", () => api.testCredential(provider.id));
    if (result && "ok" in result) setTestResult(result);
  }

  return (
    <div className="surface-card overflow-hidden">
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h3 className="flex items-center gap-2 font-display text-[13px] font-semibold text-ink">
            <KeyRound className="h-4 w-4 text-accent-soft" />
            Credencial de cota
          </h3>
          <p className="mt-1 max-w-lg text-[11px] leading-relaxed text-ink-muted">
            Armazenada com a proteção do sistema operacional (DPAPI). O valor completo nunca é enviado à interface, registrado em logs ou
            gravado em texto puro.
          </p>
        </div>
        {credential.linked ? (
          <Badge variant="success" className="shrink-0 gap-1">
            <ShieldCheck className="h-3 w-3" />
            no cofre
          </Badge>
        ) : provider.credentialMissing ? (
          <Badge variant="warning" className="shrink-0">
            necessária
          </Badge>
        ) : (
          <Badge variant="neutral" className="shrink-0">
            não necessária
          </Badge>
        )}
      </div>

      <div className="px-5 py-4">
        {!encryptionAvailable ? (
          <div className="mb-3 flex items-start gap-2 rounded-lg border border-danger/25 bg-danger/[0.06] px-3 py-2 text-[11px] text-danger">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            A criptografia do sistema operacional não está disponível. Por segurança, nenhuma credencial será gravada.
          </div>
        ) : null}

        {credential.linked ? (
          <div className="rounded-xl border border-line bg-white/[0.02] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-ink-faint" />
                  <span className="font-mono text-[12px] text-ink-soft">{credential.masked ?? "valor protegido"}</span>
                </div>
                <div className="mt-1 text-[10px] text-ink-faint">
                  {credential.label ?? "Credencial"} · origem{" "}
                  {credential.source === "opencode" ? "OpenCode (copiada com autorização)" : "manual"}
                  {credential.lastTestedAt ? ` · testada ${formatDateTime(credential.lastTestedAt)}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => void test()} loading={pendingKey === "test-credential"}>
                  <FlaskConical className="h-3.5 w-3.5" />
                  Testar
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(true)} aria-label="Remover credencial">
                  <Trash2 className="h-3.5 w-3.5 text-danger" />
                </Button>
              </div>
            </div>
            {credential.lastError ? (
              <div className="mt-2 rounded-md border border-danger/20 bg-danger/[0.06] px-2.5 py-1.5 text-[10px] text-danger">
                {credential.lastError}
              </div>
            ) : null}
            {testResult ? (
              <div
                className={
                  testResult.ok
                    ? "mt-2 rounded-md border border-success/20 bg-success/[0.06] px-2.5 py-1.5 text-[10px] text-success"
                    : "mt-2 rounded-md border border-danger/20 bg-danger/[0.06] px-2.5 py-1.5 text-[10px] text-danger"
                }
              >
                {testResult.message}
                {testResult.accountLabel ? ` · conta ${testResult.accountLabel}` : ""}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <div>
                <Label htmlFor="credential-secret">Chave do provedor</Label>
                <div className="relative">
                  <Input
                    id="credential-secret"
                    type={showSecret ? "text" : "password"}
                    value={secret}
                    onChange={(event) => setSecret(event.target.value)}
                    placeholder="Cole a chave fornecida pelo provedor"
                    autoComplete="off"
                    spellCheck={false}
                    disabled={!encryptionAvailable}
                    className="pr-9 font-mono text-[12px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((value) => !value)}
                    aria-label={showSecret ? "Ocultar chave" : "Mostrar chave"}
                    className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-ink-faint hover:bg-white/[0.06] hover:text-ink"
                  >
                    {showSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              <div>
                <Label htmlFor="credential-label">Rótulo (opcional)</Label>
                <Input
                  id="credential-label"
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="Ex.: conta principal"
                  maxLength={160}
                  className="sm:w-[180px]"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" size="sm" onClick={() => void saveSecret()} loading={pendingKey === "save-secret"} disabled={!encryptionAvailable}>
                <Lock className="h-3.5 w-3.5" />
                Salvar no cofre
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
                <Unplug className="h-3.5 w-3.5" />
                Importar do OpenCode
              </Button>
              <span className="text-[10px] text-ink-faint">A cópia do OpenCode exige autorização explícita na próxima etapa.</span>
            </div>
            {testResult ? (
              <div
                className={
                  testResult.ok
                    ? "rounded-md border border-success/20 bg-success/[0.06] px-2.5 py-1.5 text-[10px] text-success"
                    : "rounded-md border border-danger/20 bg-danger/[0.06] px-2.5 py-1.5 text-[10px] text-danger"
                }
              >
                {testResult.message}
              </div>
            ) : null}
          </div>
        )}
      </div>

      <ImportCredentialDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        provider={provider}
        onImported={() => setTestResult(null)}
      />

      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title="Remover credencial deste provedor?"
        description="O valor criptografado será apagado do cofre local. Consultas de cota que dependem desta credencial deixarão de funcionar até que uma nova chave seja vinculada."
        confirmLabel="Remover"
        loading={pendingKey === "remove-credential"}
        onConfirm={async () => {
          const result = await run("remove-credential", () => api.removeCredential(provider.id));
          if (result) setConfirmRemove(false);
        }}
      />
    </div>
  );
}

function ImportCredentialDialog({
  open,
  onOpenChange,
  provider,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  provider: ProviderDetail;
  onImported: () => void;
}) {
  const { run, pendingKey } = useAsyncAction();
  const pushToast = useUiStore((state) => state.pushToast);
  const [options, setOptions] = useState<OpenCodeCredentialOption[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(false);

  async function loadOptions() {
    setLoading(true);
    try {
      const list = await api.listOpenCodeCredentials();
      setOptions(list);
    } catch (error) {
      pushToast({ kind: "error", title: "Não foi possível listar credenciais do OpenCode", message: errorMessage(error) });
    } finally {
      setLoading(false);
    }
  }

  async function handleOpenChange(nextOpen: boolean) {
    onOpenChange(nextOpen);
    if (nextOpen && options === null) await loadOptions();
    if (!nextOpen) {
      setSelected(null);
      setAuthorized(false);
    }
  }

  async function importCredential() {
    if (!selected || !authorized) return;
    const result = await run("import-credential", () => api.linkOpenCodeCredential(provider.id, selected));
    if (result && "ok" in result && result.ok) {
      onImported();
      onOpenChange(false);
      setSelected(null);
      setAuthorized(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => void handleOpenChange(next)}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Unplug className="h-4 w-4 text-accent-soft" />
            Importar credencial do OpenCode
          </DialogTitle>
          <DialogDescription>
            O Control Center não lê credenciais do OpenCode sem a sua autorização. Selecione a credencial, confirme a autorização e o valor será copiado
            diretamente para o cofre criptografado do Windows — nunca para a interface ou logs.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-[11px] text-ink-muted">
              Provedor de destino: <span className="text-ink-soft">{provider.name}</span>
            </div>
            <Button size="sm" variant="ghost" onClick={() => void loadOptions()} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              Atualizar
            </Button>
          </div>

          {loading && !options ? (
            <div className="flex items-center justify-center gap-2 py-10 text-[11px] text-ink-faint">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              Consultando o OpenCode local…
            </div>
          ) : options && options.length ? (
            <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {options.map((option) => (
                <label
                  key={option.id}
                  className={
                    selected === option.id
                      ? "flex cursor-pointer items-center gap-3 rounded-lg border border-accent/35 bg-accent/[0.07] px-3 py-2.5"
                      : "flex cursor-pointer items-center gap-3 rounded-lg border border-line bg-white/[0.015] px-3 py-2.5 hover:border-line-strong"
                  }
                >
                  <input
                    type="radio"
                    name="opencode-credential"
                    value={option.id}
                    checked={selected === option.id}
                    onChange={() => setSelected(option.id)}
                    className="h-3.5 w-3.5 accent-[#8b7bff]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-[12px] text-ink-soft">{option.label}</span>
                      <Badge variant="outline" className="px-1.5 py-0 text-[8px] tracking-normal">
                        {option.type}
                      </Badge>
                      {option.active ? (
                        <Badge variant="success" className="px-1.5 py-0 text-[8px] tracking-normal">
                          ativa
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[9px] text-ink-faint">
                      <span>{option.masked}</span>
                      <span className="text-ink-faint/40">·</span>
                      <span>{option.integrationID}</span>
                      {option.compatibleProviders.length ? (
                        <>
                          <span className="text-ink-faint/40">·</span>
                          <span>compatível: {option.compatibleProviders.join(", ")}</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                  {selected === option.id ? <Check className="h-4 w-4 shrink-0 text-accent-soft" /> : null}
                </label>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-line bg-white/[0.015] px-3 py-4 text-[11px] leading-relaxed text-ink-muted">
              Nenhuma credencial utilizável foi encontrada no OpenCode para importação. Você ainda pode colar uma chave manualmente na tela anterior.
            </div>
          )}

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-warning/20 bg-warning/[0.04] px-3 py-2.5">
            <input
              type="checkbox"
              checked={authorized}
              onChange={(event) => setAuthorized(event.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 accent-[#f2b45c]"
            />
            <span className="text-[10px] leading-relaxed text-ink-muted">
              Autorizo copiar a credencial selecionada do armazenamento do OpenCode para o cofre criptografado deste aplicativo. Entendo que o Control
              Center não altera as configurações nem o comportamento do OpenCode.
            </span>
          </label>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            disabled={!selected || !authorized}
            loading={pendingKey === "import-credential"}
            onClick={() => void importCredential()}
          >
            <Lock className="h-3.5 w-3.5" />
            Copiar com autorização
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
