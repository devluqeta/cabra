import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { HashRouter } from "react-router-dom";
import { App } from "./App";
import { queryClient } from "./lib/query";
import "./styles.css";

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
        <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#07080b", color: "#eef0f6", padding: 24 }}>
          <div style={{ maxWidth: 520, textAlign: "center" }}>
            <div style={{ fontSize: 13, letterSpacing: "0.12em", textTransform: "uppercase", color: "#ff6f80" }}>Erro de interface</div>
            <h1 style={{ fontFamily: "Segoe UI Variable Display, Segoe UI, sans-serif", fontSize: 22, margin: "10px 0" }}>
              O painel encontrou um problema ao renderizar.
            </h1>
            <p style={{ color: "#999fb1", fontSize: 13, lineHeight: 1.6 }}>
              Nenhum dado de credencial é exibido nesta tela. Recarregue o aplicativo para tentar novamente.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{ marginTop: 16, background: "#8b7bff", color: "#0d0b18", border: 0, borderRadius: 9, padding: "9px 16px", fontWeight: 600, cursor: "pointer" }}
            >
              Recarregar
            </button>
            <pre style={{ marginTop: 20, color: "#686f82", fontSize: 10, whiteSpace: "pre-wrap", textAlign: "left" }}>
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
      <QueryClientProvider client={queryClient}>
        <HashRouter>
          <App />
        </HashRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
