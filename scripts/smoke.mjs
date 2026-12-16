import fs from "node:fs";
import path from "node:path";
import { _electron as electron } from "playwright-core";

const root = process.cwd();
const artifacts = path.join(root, "artifacts");
fs.mkdirSync(artifacts, { recursive: true });
const smokeProfile = path.join(root, ".smoke-profile");
fs.rmSync(smokeProfile, { recursive: true, force: true });
fs.mkdirSync(smokeProfile, { recursive: true });

const pageErrors = [];
const consoleErrors = [];

const electronApp = await electron.launch({
  args: [root],
  cwd: root,
  env: { ...process.env, OCC_SMOKE_TEST: "1", OCC_DATA_DIR: smokeProfile },
  timeout: 30_000,
});

try {
  const mainProcess = electronApp.process();
  mainProcess.stdout?.on("data", (chunk) => console.log("[main]", String(chunk).trim()));
  mainProcess.stderr?.on("data", (chunk) => console.error("[main:err]", String(chunk).trim()));
  const page = await electronApp.firstWindow({ timeout: 30_000 });
  page.on("pageerror", (error) => pageErrors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.waitForLoadState("domcontentloaded");
  await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(artifacts, "00-boot.png"), fullPage: false });
  console.log("[smoke] boot body:", (await page.locator("body").innerText()).slice(0, 600).replace(/\s+/g, " "));

  // First run on a clean profile shows the onboarding wizard. It is part of the
  // product, so the smoke test exercises it and then chooses "Configurar depois".
  const welcome = page.getByText("Bem-vindo ao seu centro de controle", { exact: false }).first();
  if (await welcome.isVisible().catch(() => false)) {
    await page.screenshot({ path: path.join(artifacts, "00-onboarding.png"), fullPage: false });
    await page.getByRole("button", { name: /Configurar depois/i }).first().click({ timeout: 15_000 });
    await page.waitForTimeout(1500);
    console.log("[smoke] onboarding ok (configurar depois)");
  }

  try {
    await page.getByText("Painel operacional", { exact: false }).first().waitFor({ timeout: 60_000 });
  } catch (error) {
    await page.screenshot({ path: path.join(artifacts, "00-failure.png"), fullPage: false });
    console.error("[smoke] failed body:", (await page.locator("body").innerText()).slice(0, 2000));
    console.error("[smoke] page errors:", pageErrors);
    console.error("[smoke] console errors:", consoleErrors);
    throw error;
  }
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(artifacts, "01-dashboard.png"), fullPage: false });
  console.log("[smoke] dashboard ok");

  const routes = [
    { link: "Provedores", text: "Integrações reais", file: "02-providers.png" },
    { link: "Modelos", text: "Catálogo e uso observado", file: "03-models.png" },
    { link: "Cotas", text: "Medidores independentes", file: "04-quotas.png" },
    { link: "Uso", text: "Histórico local", file: "05-usage.png" },
    { link: "Atividade", text: "Linha do tempo", file: "06-activity.png" },
    { link: "Agent Workspace", text: "Agent Workspace", file: "06b-workspace.png" },
    { link: "Mascotes", text: "Biblioteca", file: "06c-mascots.png" },
    { link: "Alertas", text: "Central de notificações", file: "07-alerts.png" },
    { link: "Configurações", text: "Preferências locais", file: "08-settings.png" },
    { link: "Diagnóstico", text: "Ferramentas de suporte", file: "09-diagnostics.png" },
    { link: "Design System", text: "Referência viva", file: "09b-design-system.png" },
    { link: "Sobre", text: "Sua IA. Seu controle.", file: "09c-about.png" },
  ];

  for (const route of routes) {
    const nav = page.getByRole("link", { name: route.link, exact: true }).first();
    await nav.click({ timeout: 10_000 });
    await page.getByText(route.text, { exact: false }).first().waitFor({ timeout: 20_000 });
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(artifacts, route.file), fullPage: false });
    console.log(`[smoke] ${route.link} ok`);
  }

  const body = (await page.locator("body").innerText()).toLowerCase();
  const checks = ["configurações", "diagnóstico", "sistema"];
  for (const check of checks) {
    if (!body.includes(check)) throw new Error(`Texto ausente na interface: ${check}`);
  }

  if (pageErrors.length) throw new Error(`Erros de página: ${pageErrors.join(" | ")}`);
  if (consoleErrors.length) {
    console.warn(`[smoke] console errors: ${consoleErrors.join(" | ")}`);
  }

  await page.getByRole("link", { name: "Provedores", exact: true }).first().click();
  await page.getByText("Integrações reais", { exact: false }).first().waitFor({ timeout: 15_000 });
  await page.locator('a[href*="/providers/"]').first().click();
  await page.getByText("Visão geral", { exact: false }).first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(artifacts, "11-provider-detail.png"), fullPage: false });
  await page.getByRole("tab", { name: "Configuração" }).click();
  await page.getByText("Credencial de cota", { exact: false }).first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(artifacts, "12-provider-settings.png"), fullPage: false });
  console.log("[smoke] provider detail ok");

  await page.getByRole("link", { name: "Modelos", exact: true }).first().click();
  await page.getByText("Catálogo e uso observado", { exact: false }).first().waitFor({ timeout: 15_000 });
  await page.locator('a[href*="/models/"]').first().click();
  await page.getByText("Cotas aplicáveis", { exact: false }).first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(artifacts, "13-model-detail.png"), fullPage: false });
  console.log("[smoke] model detail ok");

  await page.getByRole("link", { name: "Início", exact: true }).first().click();
  await page.getByText("Painel operacional", { exact: false }).first().waitFor({ timeout: 15_000 });
  await page.setViewportSize({ width: 420, height: 900 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(artifacts, "10-mobile.png"), fullPage: false });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 2) throw new Error(`Layout móvel com overflow horizontal: ${overflow}px`);
  const mobileNavVisible = await page.locator("nav").filter({ hasText: "Início" }).last().isVisible();
  if (!mobileNavVisible) throw new Error("Navegação móvel não visível em 420px");
  console.log("[smoke] mobile ok");

  console.log("[smoke] todas as rotas renderizaram");
  console.log(`[smoke] screenshots em ${artifacts}`);
} finally {
  await electronApp.close();
  try {
    fs.rmSync(smokeProfile, { recursive: true, force: true });
  } catch {
    // ignore cleanup failures
  }
}