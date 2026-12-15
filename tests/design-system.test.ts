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

describe("Design System — tokens e linguagem visual", () => {
  it("expõe a paleta brasileira oficial", () => {
    for (const hex of ["#00a859", "#58cc02", "#d7ffb8", "#a5ed6e", "#ffd400", "#0064d0", "#1cb0f6", "#b85e46", "#000437", "#777777", "#4b4b4b", "#afafaf", "#f6f4ee", "#ffffff"]) {
      expect(styles.toLowerCase(), `cor ausente: ${hex}`).toContain(hex);
    }
  });

  it("mantém tokens semânticos distintos para os dois temas", () => {
    const darkBlock = styles.slice(styles.indexOf(".dark {"));
    expect(styles).toContain("--color-canvas");
    expect(styles).toContain("--color-surface");
    expect(styles).toContain("--color-ink");
    expect(darkBlock).toContain("--color-canvas");
    expect(darkBlock).toContain("--color-ink");
  });

  it("usa superfícies chapadas, sem sombras suaves", () => {
    expect(styles).toContain("box-shadow: none");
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
    const files = readAllFiles(path.join(root, "src"), (file) => /\.(ts|tsx)$/.test(file));
    const offenders = files.filter((entry) => entry.content.includes("liquid-glass"));
    expect(offenders.map((entry) => entry.file)).toEqual([]);
  });

  it("mantém o estilo adesivo (contorno de 2 px e afundamento no clique)", () => {
    const button = fs.readFileSync(path.join(root, "src", "renderer", "components", "ui", "button.tsx"), "utf8");
    expect(button).toContain("border-2");
    expect(button).toContain("active:translate-y");
    const card = fs.readFileSync(path.join(root, "src", "renderer", "components", "ui", "card.tsx"), "utf8");
    expect(card).toContain("surface-card");
  });
});
