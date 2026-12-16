import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useUiStore, type ToastItem } from "@/store/ui";
import { cn } from "@/lib/utils";

const TONE = {
  info: { icon: Info, className: "border-info/40 bg-info/10 text-info", bar: "bg-info" },
  success: { icon: CircleCheck, className: "border-success/40 bg-success/10 text-success", bar: "bg-success" },
  warning: { icon: TriangleAlert, className: "border-warning/45 bg-warning/10 text-warning", bar: "bg-warning-fill" },
  error: { icon: CircleAlert, className: "border-danger/45 bg-danger/10 text-danger", bar: "bg-danger" },
} as const;

export function Toaster() {
  const toasts = useUiStore((state) => state.toasts);
  const dismiss = useUiStore((state) => state.dismissToast);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-[76px] right-3 z-[100] flex w-[calc(100vw-24px)] max-w-[380px] flex-col gap-2 lg:bottom-5 lg:right-5"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={() => dismiss(toast.id)} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function ToastCard({ toast, onDismiss }: { toast: ToastItem; onDismiss: () => void }) {
  const tone = TONE[toast.kind];
  const Icon = tone.icon;
  const duration = toast.durationMs ?? (toast.kind === "error" ? 9000 : 5500);
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(timer);
  }, [duration, onDismiss]);
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.98 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-auto relative overflow-hidden rounded-2xl border border-line bg-elevated shadow-[0_18px_40px_-20px_rgba(0,0,0,0.45)]"
      role={toast.kind === "error" ? "alert" : "status"}
    >
      <div className="flex items-start gap-3 p-3.5 pr-9">
        <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl border", tone.className)}>
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-bold leading-snug text-ink">{toast.title}</div>
          {toast.message ? <div className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">{toast.message}</div> : null}
          {toast.action ? (
            toast.action.to ? (
              <Link
                to={toast.action.to}
                onClick={onDismiss}
                className="mt-2 inline-flex h-7 items-center rounded-lg border border-line bg-panel px-2.5 text-[10px] font-bold text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
              >
                {toast.action.label}
              </Link>
            ) : (
              <button
                type="button"
                onClick={onDismiss}
                className="mt-2 inline-flex h-7 items-center rounded-lg border border-line bg-panel px-2.5 text-[10px] font-bold text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
              >
                {toast.action.label}
              </button>
            )
          ) : null}
        </div>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Fechar notificação"
        className="absolute right-2 top-2.5 grid h-6 w-6 place-items-center rounded-md text-ink-faint transition-colors hover:bg-ink/[0.06] hover:text-ink"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      <motion.div
        className={cn("absolute inset-x-0 bottom-0 h-[2px] origin-left opacity-60", tone.bar)}
        initial={{ scaleX: 1 }}
        animate={{ scaleX: 0 }}
        transition={{ duration: duration / 1000, ease: "linear" }}
      />
    </motion.div>
  );
}
