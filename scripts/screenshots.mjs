/**
 * Captura screenshots reais do aplicativo nos temas claro e escuro.
 * Uso: npm run screenshots  ->  artifacts/visual/
 * Perfil isolado (OCC_DATA_DIR), nada do uso normal é tocado.
 */
import fs from "node:fs";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const root = process.cwd();
const out = path.join(root, "artifacts", "visual");
fs.mkdirSync(out, { recursive: true });
const profile = path.join(root, ".screenshots-profile");
fs.rmSync(profile, { recursive: true, force: true });
fs.mkdirSync(profile, { recursive: true });

const errors = [];
const app = await electron.launch({
  args: [root],
  cwd: root,
  env: { ...process.env, OCC_SMOKE_TEST: "1", OCC_DATA_DIR: profile },
  timeout: 30_000,
});

try {
  const page = await app.firstWindow({ timeout: 30_000 });
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await page.waitForLoadState("domcontentloaded");
  await page.waitForTimeout(5000);

  const later = page.getByRole("button", { name: /Configurar depois/i }).first();
  if (await later.isVisible().catch(() => false)) await later.click({ timeout: 10_000 }).catch(() => {});
  await page.getByText("Painel operacional", { exact: false }).first().waitFor({ timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(2000);

  const routes = [
    { link: "Início", text: "Painel operacional", name: "dashboard" },
    { link: "Provedores", text: "Integrações reais", name: "providers" },
    { link: "Modelos", text: "Catálogo e uso observado", name: "models" },
    { link: "Cotas", text: "Medidores independentes", name: "quotas" },
    { link: "Uso", text: "Histórico local", name: "usage" },
    { link: "Atividade", text: "Linha do tempo", name: "activity" },
    { link: "Agent Workspace", text: "Agent Workspace", name: "workspace" },
    { link: "Mascotes", text: "Biblioteca", name: "mascots" },
    { link: "Alertas", text: "Central de notificações", name: "alerts" },
    { link: "Configurações", text: "Preferências locais", name: "settings" },
    { link: "Diagnóstico", text: "Ferramentas de suporte", name: "diagnostics" },
    { link: "Design System", text: "Referência viva", name: "design-system" },
    { link: "Sobre", text: "Sua IA. Seu controle.", name: "about" },
  ];

  async function shoot(name) {
    await page.waitForTimeout(1100);
    await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: false });
    console.log("[screenshots]", name);
  }

  for (const theme of [
    { button: "Tema claro", prefix: "light" },
    { button: "Tema escuro", prefix: "dark" },
  ]) {
    const btn = page.getByRole("button", { name: theme.button }).first();
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
      await page.waitForTimeout(700);
    }
    for (const route of routes) {
      await page.getByRole("link", { name: route.link, exact: true }).first().click();
      await page.getByText(route.text, { exact: false }).first().waitFor({ timeout: 20_000 }).catch(() => {});
      await shoot(`${theme.prefix}-${route.name}`);
    }
    await page.setViewportSize({ width: 420, height: 900 });
    await page.getByRole("link", { name: "Início", exact: true }).first().click().catch(() => {});
    await shoot(`${theme.prefix}-mobile`);
    await page.setViewportSize({ width: 1460, height: 900 });
  }

  console.log(`[screenshots] concluído em ${out}`);
} finally {
  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  if (errors.length) console.warn("[screenshots] erros:", errors.slice(0, 10));
}
