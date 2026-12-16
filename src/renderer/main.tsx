import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { HashRouter } from "react-router-dom";
import { App } from "./App";
import { queryClient } from "./lib/query";
import { ThemeProvider } from "./themes/theme-provider";
import { applyInitialTheme } from "./themes/theme";
import "@fontsource/nunito/500.css";
import "@fontsource/nunito/700.css";
import "@fontsource/nunito/800.css";
import "./styles.css";

// Aplica o tema salvo antes da primeira pintura, evitando "flash".
applyInitialTheme();

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error("Erro de renderização", error);
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#090909", color: "#f5f5f5", padding: 24 }}>
          <div style={{ maxWidth: 520, textAlign: "center" }}>
            <div style={{ fontSize: 13, letterSpacing: "0.12em", textTransform: "uppercase", color: "#ff5269" }}>Erro de interface</div>
            <h1 style={{ fontFamily: "Nunito, Segoe UI, sans-serif", fontSize: 22, margin: "10px 0" }}>
              O Cabra encontrou um problema ao renderizar.
            </h1>
            <p style={{ color: "#b8b8b8", fontSize: 13, lineHeight: 1.6 }}>
              Nenhum dado de credencial é exibido nesta tela. Recarregue o aplicativo para tentar novamente.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{ marginTop: 16, background: "#ff1738", color: "#090909", border: "2px solid #b80020", borderRadius: 12, padding: "9px 16px", fontWeight: 700, cursor: "pointer" }}
            >
              Recarregar
            </button>
            <pre style={{ marginTop: 20, color: "#8a8a8a", fontSize: 10, whiteSpace: "pre-wrap", textAlign: "left" }}>
              {this.state.error.message}
            </pre>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const root = document.getElementById("root");
if (!root) throw new Error("Elemento raiz não encontrado.");

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <HashRouter>
            <App />
          </HashRouter>
        </QueryClientProvider>
      </ThemeProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
