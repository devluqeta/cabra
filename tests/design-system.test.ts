import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const styles = fs.readFileSync(path.join(root, "src", "renderer", "styles.css"), "utf8");

function readAllFiles(dir: string, filter: (file: string) => boolean): Array<{ file: string; content: string }> {
  const out: Array<{ file: string; content: string }> = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...readAllFiles(full, filter));
    else if (filter(full)) out.push({ file: full, content: fs.readFileSync(full, "utf8") });
  }
  return out;
}

const rendererFiles = readAllFiles(path.join(root, "src", "renderer"), (file) => /\.(ts|tsx|css)$/.test(file));
const rendererCode = rendererFiles
  .filter((entry) => !entry.file.includes(path.join("assets", "providers")))
  .map((entry) => entry.content)
  .join("\n");

describe("Design System Red Neon — tokens e linguagem visual", () => {
  it("expõe a paleta oficial Red Neon (preto, branco e vermelho)", () => {
    for (const hex of [
      "#ff1738", // red neon
      "#e5092f", // red primary
      "#b80020", // red deep
      "#780014", // red dark
      "#ff5269", // red soft
      "#ffe3e8", // red pale
      "#000000",
      "#090909",
      "#121212",
      "#1b1b1b",
      "#262626",
      "#777777",
      "#b8b8b8",
      "#f5f5f5",
      "#ffffff",
    ]) {
      expect(styles.toLowerCase(), `cor ausente: ${hex}`).toContain(hex);
    }
  });

  it("não mantém nenhuma cor da identidade antiga na folha de estilo", () => {
    for (const legacy of ["#00a859", "#58cc02", "#d7ffb8", "#a5ed6e", "#ffd400", "#0064d0", "#1cb0f6", "#b85e46", "#000437", "#f6f4ee", "#4b4b4b", "#afafaf"]) {
      expect(styles.toLowerCase(), `cor antiga ainda presente: ${legacy}`).not.toContain(legacy);
    }
  });

  it("mantém tokens semânticos distintos para os dois temas", () => {
    const darkBlock = styles.slice(styles.indexOf(".dark {"));
    expect(styles).toContain("--color-canvas");
    expect(styles).toContain("--color-surface");
    expect(styles).toContain("--color-ink");
    expect(styles).toContain("--color-accent");
    expect(styles).toContain("--color-focus");
    expect(darkBlock).toContain("--color-canvas");
    expect(darkBlock).toContain("--color-ink");
    expect(darkBlock).toContain("--color-accent");
  });

  it("mantém a sidebar preta como base da identidade", () => {
    for (const token of [
      "--color-sidebar",
      "--color-sidebar-line",
      "--color-sidebar-ink",
      "--color-sidebar-muted",
      "--color-sidebar-faint",
      "--color-sidebar-hover",
      "--color-sidebar-active",
    ]) {
      expect(styles).toContain(token);
    }
  });

  it("usa superfícies chapadas, sem vidro ou desfoque decorativo", () => {
    expect(styles).toContain("box-shadow: var(--shadow-card)");
    expect(styles).not.toContain("backdrop-filter");
    expect(styles).not.toContain("backdrop-blur");
  });

  it("não mantém nenhum vestígio de Liquid Glass", () => {
    expect(styles).not.toContain("liquid-glass");
    expect(styles).not.toContain(".lg-surface");
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    expect(pkg.dependencies["liquid-glass-react"]).toBeUndefined();
  });

  it("não importa liquid-glass em nenhum arquivo do renderer", () => {
    const offenders = rendererFiles.filter((entry) => entry.content.includes("liquid-glass"));
    expect(offenders.map((entry) => entry.file)).toEqual([]);
  });

  it("mantém o feedback físico dos botões e o card padrão", () => {
    const button = fs.readFileSync(path.join(root, "src", "renderer", "components", "ui", "button.tsx"), "utf8");
    expect(button).toContain("active:translate-y-[1px]");
    expect(button).toContain("bg-accent");
    expect(button).toContain("rounded-xl");
    const card = fs.readFileSync(path.join(root, "src", "renderer", "components", "ui", "card.tsx"), "utf8");
    expect(card).toContain("surface-card");
  });

  it("não usa verde, azul ou amarelo como cor de interface em nenhum componente", () => {
    const forbidden = [
      "#00a859",
      "#58cc02",
      "#d7ffb8",
      "#a5ed6e",
      "#ffd400",
      "#0064d0",
      "#1cb0f6",
      "#b85e46",
      "#000437",
    ];
    for (const hex of forbidden) {
      expect(rendererCode.toLowerCase(), `hex antiga em componente: ${hex}`).not.toContain(hex);
    }
    const legacyClasses = [
      "bg-green",
      "bg-blue",
      "bg-sun",
      "bg-paper",
      "bg-anxious",
      "bg-leaf",
      "text-green",
      "text-blue",
      "text-sun",
      "border-green",
      "border-blue",
      "border-sun",
      "border-paper",
    ];
    for (const cls of legacyClasses) {
      expect(rendererCode, `classe antiga em uso: ${cls}`).not.toMatch(new RegExp(`${cls}(?![a-z-])`));
    }
  });

  it("mantém a navegação com identidade própria e destaque vermelho", () => {
    const sidebar = fs.readFileSync(
      path.join(root, "src", "renderer", "components", "layout", "sidebar.tsx"),
      "utf8",
    );
    expect(sidebar).toContain("bg-sidebar");
    expect(sidebar).toContain("bg-sidebar-active");
    expect(sidebar).toContain("text-sidebar-ink");
    for (const label of [
      "Início",
      "Provedores",
      "Modelos",
      "Cotas",
      "Uso",
      "Atividade",
      "Agent Workspace",
      "Mascotes",
      "Alertas",
      "Configurações",
      "Diagnóstico",
      "Sobre",
    ]) {
      expect(sidebar, `seção ausente na navegação: ${label}`).toContain(label);
    }
  });

  it("documenta a identidade no DESIGN.md", () => {
    const design = fs.readFileSync(path.join(root, "DESIGN.md"), "utf8");
    expect(design.toLowerCase()).toContain("red neon");
    expect(design).toContain("#FF1738");
    expect(design).toContain("#E5092F");
    expect(design).toContain("cabra de corpo inteiro");
  });
});

describe("Design System 3.3 — estados semânticos independentes da marca", () => {
  it("define tokens semânticos próprios nos dois temas", () => {
    const darkBlock = styles.slice(styles.indexOf(".dark {"));
    expect(styles).toContain("--color-success: #15803d");
    expect(styles).toContain("--color-danger: #b91c1c");
    expect(styles).toContain("--color-warning: #b45309");
    expect(darkBlock).toContain("--color-success: #4ade80");
    expect(darkBlock).toContain("--color-warning: #fbbf24");
  });

  it("não reaproveita o vermelho da marca como estado saudável", () => {
    const successToken = styles.match(/--color-success:\s*(#[0-9a-f]{6})/i)?.[1];
    const accentToken = styles.match(/--color-accent:\s*(#[0-9a-f]{6})/i)?.[1];
    expect(successToken?.toLowerCase()).not.toBe(accentToken?.toLowerCase());
    expect(successToken?.toLowerCase()).not.toBe("#ff1738");
    expect(successToken?.toLowerCase()).not.toBe("#e5092f");
  });

  it("toasts usam a categoria semântica e nunca o vermelho de marca para sucesso", () => {
    const toaster = fs.readFileSync(
      path.join(root, "src", "renderer", "components", "layout", "toaster.tsx"),
      "utf8",
    );
    expect(toaster).toContain("border-success/40 bg-success/10 text-success");
    expect(toaster).toContain("bg-danger");
    expect(toaster).not.toContain("bg-accent");
    expect(toaster).toContain('aria-label="Fechar');
  });

  it("componentes de status consomem os seletores compartilhados", () => {
    const provider = fs.readFileSync(
      path.join(root, "src", "renderer", "components", "provider", "provider-card.tsx"),
      "utf8",
    );
    expect(provider).toContain("providerConnectionTone");
    const topbar = fs.readFileSync(
      path.join(root, "src", "renderer", "components", "layout", "topbar.tsx"),
      "utf8",
    );
    expect(topbar).toContain("chipToneClass[view.tone]");
    expect(topbar).not.toContain('connected ? "border-accent');
  });

  it("documenta as cores de estado", () => {
    const doc = fs.readFileSync(path.join(root, "docs", "status-colors.md"), "utf8");
    expect(doc).toContain("#15803D");
    expect(doc).toContain("nunca");
    const design = fs.readFileSync(path.join(root, "DESIGN.md"), "utf8");
    expect(design).toContain("Sucesso/verde");
    expect(design).toContain("Nunca");
  });
});
