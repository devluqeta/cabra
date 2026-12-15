import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { useEffect } from "react";
import { useUiStore, type ToastItem } from "@/store/ui";
import { cn } from "@/lib/utils";

const TONE = {
  info: { icon: Info, className: "border-info/25 text-info", bar: "bg-info" },
  success: { icon: CircleCheck, className: "border-success/25 text-success", bar: "bg-success" },
  warning: { icon: TriangleAlert, className: "border-warning/25 text-warning", bar: "bg-warning" },
  error: { icon: CircleAlert, className: "border-danger/30 text-danger", bar: "bg-danger" },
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
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, toast.kind === "error" ? 9000 : 5500);
    return () => window.clearTimeout(timer);
  }, [onDismiss, toast.kind]);
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.98 }}
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-auto relative overflow-hidden rounded-xl border border-line-strong bg-[#11141c]/95 shadow-[0_20px_60px_-20px_rgba(0,0,0,.9)] backdrop-blur-xl"
    >
      <div className="flex items-start gap-3 p-3.5 pr-9">
        <span className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border bg-white/[0.02]", tone.className)}>
          <Icon className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-medium leading-snug text-ink">{toast.title}</div>
          {toast.message ? <div className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">{toast.message}</div> : null}
        </div>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Fechar notificação"
        className="absolute right-2 top-2.5 grid h-6 w-6 place-items-center rounded-md text-ink-faint transition-colors hover:bg-white/[0.06] hover:text-ink"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      <motion.div
        className={cn("absolute inset-x-0 bottom-0 h-[2px] origin-left opacity-60", tone.bar)}
        initial={{ scaleX: 1 }}
        animate={{ scaleX: 0 }}
        transition={{ duration: toast.kind === "error" ? 9 : 5.5, ease: "linear" }}
      />
    </motion.div>
  );
}
