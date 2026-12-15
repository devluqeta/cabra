import { useState } from "react";
import { Plus, SlidersHorizontal, Trash2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { ReliabilityBadge } from "@/components/common/status";
import { useAsyncAction } from "@/hooks/use-action";
import { api } from "@/lib/api";
import { LIMIT_TYPE_LABEL, TIMEZONE, formatDateTime, formatLimitValue, formatRelative } from "@/lib/format";
import { useUiStore } from "@/store/ui";
import type { LimitType, LimitUnit, ManualLimit, ProviderDetail } from "@shared/types";

const TYPES: LimitType[] = ["RPM", "RPH", "RPD", "TPM", "TPD", "ITPM", "OTPM", "ASH", "ASD", "WEEKLY", "MONTHLY", "CREDITS", "PLAN", "SHARED", "CUSTOM"];
const UNITS: LimitUnit[] = ["requests", "tokens", "usd", "percent", "count"];
const PERIODS: Array<ManualLimit["period"]> = ["minute", "hour", "day", "week", "month"];

const PERIOD_LABEL: Record<ManualLimit["period"], string> = {
  minute: "por minuto",
  hour: "por hora",
  day: "por dia",
  week: "por semana",
  month: "por mês",
};

function defaultUnit(type: LimitType): LimitUnit {
  if (["TPM", "TPD", "ITPM", "OTPM"].includes(type)) return "tokens";
  if (type === "CREDITS") return "usd";
  if (type === "PLAN" || type === "SHARED" || type === "CUSTOM") return "count";
  return "requests";
}

function defaultPeriod(type: LimitType): ManualLimit["period"] {
  if (type === "RPM" || type === "TPM" || type === "ITPM" || type === "OTPM") return "minute";
  if (type === "RPH") return "hour";
  if (type === "WEEKLY" || type === "ASH") return "week";
  if (type === "MONTHLY" || type === "CREDITS" || type === "PLAN") return "month";
  return "day";
}

interface FormState {
  id?: string;
  type: LimitType;
  unit: LimitUnit;
  total: string;
  period: ManualLimit["period"];
  modelID: string;
  resetAt: string;
  notes: string;
}

const EMPTY_FORM: FormState = {
  type: "RPD",
  unit: "requests",
  total: "",
  period: "day",
  modelID: "",
  resetAt: "",
  notes: "",
};

function toForm(limit: ManualLimit): FormState {
  return {
    id: limit.id,
    type: limit.type,
    unit: limit.unit,
    total: String(limit.total),
    period: limit.period,
    modelID: limit.modelID ?? "",
    resetAt: limit.resetAt ? toLocalInput(limit.resetAt) : "",
    notes: limit.notes ?? "",
  };
}

function toLocalInput(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function resetLabel(limit: ManualLimit): string {
  if (!limit.resetAt) return "Sem data de reset";
  return `Reset ${formatDateTime(limit.resetAt)}`;
}

export function ManualLimitsCard({ provider }: { provider: ProviderDetail }) {
  const { run, pendingKey } = useAsyncAction();
  const pushToast = useUiStore((state) => state.pushToast);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [toDelete, setToDelete] = useState<ManualLimit | null>(null);

  function openCreate() {
    setForm(EMPTY_FORM);
    setOpen(true);
  }

  function openEdit(limit: ManualLimit) {
    setForm(toForm(limit));
    setOpen(true);
  }

  async function save() {
    const total = Number(form.total.replace(",", "."));
    if (!Number.isFinite(total) || total <= 0) {
      pushToast({ kind: "error", title: "Limite inválido", message: "Informe um total maior que zero." });
      return;
    }
    const resetAt = form.resetAt ? new Date(form.resetAt) : null;
    if (resetAt && !Number.isFinite(resetAt.getTime())) {
      pushToast({ kind: "error", title: "Data de reset inválida" });
      return;
    }
    const result = await run("save-manual", () =>
      api.saveManualLimit({
        id: form.id,
        providerID: provider.id,
        providerName: provider.name,
        modelID: form.modelID || undefined,
        type: form.type,
        unit: form.unit,
        total,
        period: form.period,
        timezone: TIMEZONE,
        resetAt: resetAt ? resetAt.toISOString() : undefined,
        notes: form.notes.trim() || undefined,
      }),
    );
    if (result && "ok" in result && result.ok) setOpen(false);
  }

  async function remove() {
    if (!toDelete) return;
    const result = await run("delete-manual", () => api.deleteManualLimit(toDelete.id));
    if (result) setToDelete(null);
  }

  const limits = provider.manualLimits ?? [];

  return (
    <div className="surface-card overflow-hidden">
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h3 className="flex items-center gap-2 font-display text-[13px] font-semibold text-ink">
            <SlidersHorizontal className="h-4 w-4 text-accent-soft" />
            Limites manuais
          </h3>
          <p className="mt-1 max-w-lg text-[11px] leading-relaxed text-ink-muted">
            Limites informados por você, usados apenas como referência local. São independentes e identificados como MANUAL — nunca como valores
            oficiais do provedor.
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={openCreate}>
          <Plus className="h-3.5 w-3.5" />
          Adicionar
        </Button>
      </div>

      <div className="px-5 py-4">
        {limits.length ? (
          <div className="space-y-2">
            {limits.map((limit) => (
              <div key={limit.id} className="flex items-center gap-3 rounded-lg border border-line bg-white/[0.015] px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-ink-soft">
                      {LIMIT_TYPE_LABEL[limit.type]} · {formatLimitValue(limit.total, limit.unit)}
                    </span>
                    <Badge variant="outline" className="px-1.5 py-0 text-[8px] tracking-normal">
                      {PERIOD_LABEL[limit.period]}
                    </Badge>
                    <ReliabilityBadge reliability="manual" withTooltip={false} className="px-1.5 py-0 text-[8px]" />
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[9px] text-ink-faint">
                    {limit.modelID ? <span className="truncate font-mono">{limit.modelID}</span> : <span>Provedor inteiro</span>}
                    <span className="text-ink-faint/40">·</span>
                    <span>{resetLabel(limit)}</span>
                    <span className="text-ink-faint/40">·</span>
                    <span>atualizado {formatRelative(limit.updatedAt)}</span>
                  </div>
                  {limit.notes ? <div className="mt-0.5 line-clamp-1 text-[9px] text-ink-faint">{limit.notes}</div> : null}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button size="icon-sm" variant="ghost" onClick={() => openEdit(limit)} aria-label="Editar limite">
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="icon-sm" variant="ghost" onClick={() => setToDelete(limit)} aria-label="Remover limite">
                    <Trash2 className="h-3.5 w-3.5 text-danger" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-[11px] leading-relaxed text-ink-faint">
            Nenhum limite manual. Adicione um limite se você conhece a cota do plano e deseja compará-la ao uso observado.
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{form.id ? "Editar limite manual" : "Novo limite manual"}</DialogTitle>
            <DialogDescription>
              O limite é salvo somente neste aplicativo. Ele não altera a conta, o OpenCode ou o provedor.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="manual-type">Tipo de limite</Label>
              <Select
                id="manual-type"
                value={form.type}
                onChange={(event) => {
                  const type = event.target.value as LimitType;
                  setForm((state) => ({ ...state, type, unit: defaultUnit(type), period: defaultPeriod(type) }));
                }}
              >
                {TYPES.map((type) => (
                  <option key={type} value={type}>
                    {LIMIT_TYPE_LABEL[type]} ({type})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="manual-unit">Unidade</Label>
              <Select
                id="manual-unit"
                value={form.unit}
                onChange={(event) => setForm((state) => ({ ...state, unit: event.target.value as LimitUnit }))}
              >
                {UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="manual-total">Total do limite</Label>
              <Input
                id="manual-total"
                type="number"
                min={0}
                step="any"
                inputMode="decimal"
                value={form.total}
                onChange={(event) => setForm((state) => ({ ...state, total: event.target.value }))}
                placeholder="Ex.: 1000"
              />
            </div>
            <div>
              <Label htmlFor="manual-period">Janela</Label>
              <Select
                id="manual-period"
                value={form.period}
                onChange={(event) => setForm((state) => ({ ...state, period: event.target.value as ManualLimit["period"] }))}
              >
                {PERIODS.map((period) => (
                  <option key={period} value={period}>
                    {PERIOD_LABEL[period]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="manual-model">Modelo (opcional)</Label>
              <Select
                id="manual-model"
                value={form.modelID}
                onChange={(event) => setForm((state) => ({ ...state, modelID: event.target.value }))}
              >
                <option value="">Provedor inteiro</option>
                {provider.models.map((model) => (
                  <option key={model.key} value={model.modelID}>
                    {model.name} ({model.modelID})
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="manual-reset">Próximo reset (opcional, hora local)</Label>
              <Input
                id="manual-reset"
                type="datetime-local"
                value={form.resetAt}
                onChange={(event) => setForm((state) => ({ ...state, resetAt: event.target.value }))}
              />
              <p className="mt-1 text-[10px] text-ink-faint">
                Se vazio, nenhum reset é presumido. O app nunca assume meia-noite como renovação.
              </p>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="manual-notes">Observações</Label>
              <Textarea
                id="manual-notes"
                value={form.notes}
                onChange={(event) => setForm((state) => ({ ...state, notes: event.target.value }))}
                placeholder="Onde este limite está documentado?"
                maxLength={500}
                rows={2}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={() => void save()} loading={pendingKey === "save-manual"}>
              Salvar limite
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(next) => {
          if (!next) setToDelete(null);
        }}
        title="Remover limite manual?"
        description="O limite será apagado apenas deste aplicativo. Nenhuma configuração do provedor ou do OpenCode será alterada."
        confirmLabel="Remover"
        loading={pendingKey === "delete-manual"}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
