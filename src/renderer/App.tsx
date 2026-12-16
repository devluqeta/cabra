import { useEffect, useRef, useState } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { CircleAlert, RefreshCw } from "lucide-react";
import { Sidebar, MobileNavDrawer, MobileTabBar } from "@/components/layout/sidebar";
import { TopBar } from "@/components/layout/topbar";
import { Toaster } from "@/components/layout/toaster";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useOccEvents } from "@/hooks/use-occ-events";
import { useBootstrap } from "@/hooks/use-api";
import { errorMessage } from "@/lib/utils";
import { CabraMark } from "@/components/brand/cabra-mark";
import { DashboardPage } from "@/pages/dashboard";
import { ProvidersPage } from "@/pages/providers";
import { ProviderDetailPage } from "@/pages/provider-detail";
import { ModelsPage } from "@/pages/models";
import { ModelDetailPage } from "@/pages/model-detail";
import { QuotasPage } from "@/pages/quotas";
import { UsagePage } from "@/pages/usage";
import { ActivityPage } from "@/pages/activity";
import { AlertsPage } from "@/pages/alerts";
import { SettingsPage } from "@/pages/settings";
import { DiagnosticsPage } from "@/pages/diagnostics";
import { WorkspacePage } from "@/pages/workspace";
import { MascotsPage } from "@/pages/mascots";
import { DesignSystemPage } from "@/pages/design-system";
import { AboutPage } from "@/pages/about";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { CredentialNotice } from "@/components/onboarding/credential-notice";
import { FloatingMascot } from "@/components/mascots/floating-mascot";

export function App() {
  useOccEvents();
  const bootstrap = useBootstrap();
  const [onboardingClosed, setOnboardingClosed] = useState(false);
  const settings = bootstrap.data?.settings;
  const notice = bootstrap.data?.credentialNotice;
  const showNotice =
    Boolean(settings?.credentials.notifyOnNew) &&
    !settings?.credentials.notifyDismissed &&
    !bootstrap.data?.onboarding.needed &&
    Boolean(notice && (notice.newCount > 0 || notice.changedCount > 0));

  if (bootstrap.isLoading && !bootstrap.data) return <BootScreen />;
  if (bootstrap.isError && !bootstrap.data) {
    return <BootError message={errorMessage(bootstrap.error)} onRetry={() => void bootstrap.refetch()} />;
  }
  return (
    <TooltipProvider delayDuration={220} skipDelayDuration={120}>
      <div className="flex h-screen min-h-0 overflow-hidden">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <main className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-[1580px] px-4 py-5 sm:px-6 lg:px-7">
              {showNotice ? <CredentialNotice newCount={notice?.newCount ?? 0} changedCount={notice?.changedCount ?? 0} /> : null}
              <ScrolledRoutes />
            </div>
          </main>
          <MobileTabBar />
        </div>
        <MobileNavDrawer />
        <Toaster />
        <FloatingMascot />
        {bootstrap.data?.onboarding.needed && !onboardingClosed ? (
          <OnboardingWizard onClose={() => setOnboardingClosed(true)} />
        ) : null}
      </div>
    </TooltipProvider>
  );
}

function ScrolledRoutes() {
  const location = useLocation();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [key, setKey] = useState(location.pathname);
  useEffect(() => {
    if (key !== location.pathname) {
      setKey(location.pathname);
      scrollRef.current?.scrollTo({ top: 0 });
      document.querySelector("main")?.scrollTo({ top: 0 });
    }
  }, [key, location.pathname]);
  return (
    <div key={location.pathname} className="page-enter" ref={scrollRef}>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/providers" element={<ProvidersPage />} />
        <Route path="/providers/:providerID" element={<ProviderDetailPage />} />
        <Route path="/models" element={<ModelsPage />} />
        <Route path="/models/:providerID/*" element={<ModelDetailPage />} />
        <Route path="/quotas" element={<QuotasPage />} />
        <Route path="/usage" element={<UsagePage />} />
        <Route path="/activity" element={<ActivityPage />} />
        <Route path="/workspace" element={<WorkspacePage />} />
        <Route path="/mascots" element={<MascotsPage />} />
        <Route path="/design" element={<DesignSystemPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/alerts" element={<AlertsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/diagnostics" element={<DiagnosticsPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  );
}

function BootScreen() {
  return (
    <div className="grid h-screen place-items-center bg-canvas">
      <div className="flex flex-col items-center gap-4">
        <div className="grid h-[68px] w-[68px] place-items-center rounded-2xl border border-line-strong bg-surface">
          <CabraMark size={48} />
        </div>
        <div className="text-center">
          <div className="font-display text-lg font-extrabold tracking-[-0.02em] text-ink">Cabra</div>
          <div className="mt-1 text-[11px] text-ink-faint">Descobrindo a instância local e carregando dados reais…</div>
        </div>
        <div className="h-1 w-36 overflow-hidden rounded-full bg-line">
          <div className="h-full w-1/2 animate-[shimmer_1.4s_ease-in-out_infinite] rounded-full bg-accent" />
        </div>
      </div>
    </div>
  );
}

function BootError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="grid h-screen place-items-center bg-canvas px-6">
      <div className="surface-card max-w-md p-6 text-center">
        <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl border border-clay-fill/40 bg-clay-fill/10 text-danger">
          <CircleAlert className="h-5 w-5" />
        </div>
        <div className="font-display text-base font-extrabold text-ink">Não foi possível iniciar o painel</div>
        <div className="mt-2 break-words text-xs leading-relaxed text-ink-muted">{message}</div>
        <Button className="mt-4" variant="secondary" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" />
          Tentar novamente
        </Button>
      </div>
    </div>
  );
}

function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="font-display text-5xl font-extrabold text-ink-faint/40">404</div>
      <div className="mt-2 text-sm text-ink-soft">Esta página não existe no Cabra.</div>
      <Button asChild variant="secondary" className="mt-4">
        <Link to="/">Voltar ao painel</Link>
      </Button>
    </div>
  );
}
