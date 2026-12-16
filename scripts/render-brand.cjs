/**
 * CABRA — rasterizador oficial da marca (SVG -> PNG).
 *
 * A fonte da verdade é o SVG vetorial `src/renderer/assets/brand/cabra-mark.svg`
 * (cabra de corpo inteiro, de perfil, sobre fundo vermelho sólido). Este script
 * roda dentro do Electron, rasteriza o SVG em um canvas local e grava todos os
 * PNGs usados pelo ícone do aplicativo, pelo instalador, pela bandeja e pela
 * documentação. Nada é baixado: funciona offline.
 *
 * Uso: npm run brand:art
 */
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const brandDir = path.join(root, "src", "renderer", "assets", "brand");
const buildDir = path.join(root, "build");
const resourcesDir = path.join(root, "resources");
const publicDir = path.join(root, "public");
const docsDir = path.join(root, "docs", "images");
for (const dir of [brandDir, buildDir, resourcesDir, publicDir, docsDir]) fs.mkdirSync(dir, { recursive: true });

const svgMaster = fs.readFileSync(path.join(brandDir, "cabra-mark.svg"), "utf8");
const fontFile = path.join(root, "node_modules", "@fontsource", "nunito", "files", "nunito-latin-800-normal.woff2");
const fontBase64 = fs.existsSync(fontFile) ? fs.readFileSync(fontFile).toString("base64") : "";

/** Mesma arte sem o fundo vermelho — símbolo isolado, com transparência real. */
function goatOnly(svg) {
  return svg
    .replace(/\s*<rect width="512" height="512" rx="116" fill="#E5092F" \/>/, "")
    .replace(/\s*<ellipse cx="258" cy="410" rx="170" ry="19" fill="#B80020" \/>/, "");
}

const GOAT = goatOnly(svgMaster);

const JOBS = [
  { file: path.join(buildDir, "icon-source.png"), width: 1024, height: 1024, svg: svgMaster },
  { file: path.join(resourcesDir, "icon.png"), width: 512, height: 512, svg: svgMaster },
  { file: path.join(brandDir, "cabra-icon.png"), width: 512, height: 512, svg: svgMaster },
  { file: path.join(brandDir, "cabra-mark.png"), width: 512, height: 512, svg: svgMaster },
  { file: path.join(buildDir, "tray-source.png"), width: 512, height: 512, svg: GOAT },
  { file: path.join(docsDir, "icon-1024.png"), width: 1024, height: 1024, svg: svgMaster },
  {
    file: path.join(brandDir, "cabra-logo-light.png"),
    width: 1360,
    height: 400,
    svg: GOAT,
    x: 16,
    y: 40,
    drawW: 320,
    drawH: 320,
    text: "CABRA",
    textX: 372,
    textY: 176,
    textSize: 178,
    textColor: "#000000",
    subtitle: "SUA IA. SEU CONTROLE.",
    subtitleY: 290,
    subtitleSize: 44,
    subtitleColor: "#777777",
  },
  {
    file: path.join(brandDir, "cabra-logo-dark.png"),
    width: 1360,
    height: 400,
    svg: GOAT,
    x: 16,
    y: 40,
    drawW: 320,
    drawH: 320,
    text: "CABRA",
    textX: 372,
    textY: 176,
    textSize: 178,
    textColor: "#FFFFFF",
    subtitle: "SUA IA. SEU CONTROLE.",
    subtitleY: 290,
    subtitleSize: 44,
    subtitleColor: "#B8B8B8",
  },
  { file: path.join(docsDir, "cabra-logo-light.png"), copyOf: path.join(brandDir, "cabra-logo-light.png") },
  { file: path.join(docsDir, "cabra-logo-dark.png"), copyOf: path.join(brandDir, "cabra-logo-dark.png") },
  { file: path.join(docsDir, "tray.png"), svg: GOAT, width: 128, height: 128 },
  {
    file: path.join(docsDir, "cabra-splash.png"),
    width: 1280,
    height: 720,
    background: "#090909",
    svg: svgMaster,
    x: 440,
    y: 188,
    drawW: 240,
    drawH: 240,
    text: "CABRA · RED NEON AI CONTROL CENTER",
    textX: 640,
    textY: 500,
    textSize: 44,
    textColor: "#FFFFFF",
    subtitle: "SUA IA. SEU CONTROLE.",
    subtitleY: 560,
    subtitleSize: 26,
    subtitleColor: "#B8B8B8",
    center: true,
  },
];

const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
  ${fontBase64 ? `@font-face { font-family: 'Nunito'; font-weight: 800; src: url(data:font/woff2;base64,${fontBase64}) format('woff2'); }` : ""}
  html, body { margin: 0; background: transparent; }
</style></head><body><script>
  window.__render = async function (job) {
    const canvas = document.createElement("canvas");
    canvas.width = job.width;
    canvas.height = job.height;
    const ctx = canvas.getContext("2d");
    if (job.background) { ctx.fillStyle = job.background; ctx.fillRect(0, 0, job.width, job.height); }
    if (job.svg) {
      const img = new Image();
      img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(job.svg)));
      await img.decode();
      ctx.drawImage(img, job.x || 0, job.y || 0, job.drawW || job.width, job.drawH || job.height);
    }
    if (job.text) {
      try { await document.fonts.load("800 10px Nunito"); await document.fonts.ready; } catch (error) { /* fonte opcional */ }
      ctx.font = "800 " + job.textSize + "px Nunito, 'Segoe UI', sans-serif";
      ctx.letterSpacing = (job.textSize * 0.02) + "px";
      ctx.fillStyle = job.textColor;
      ctx.textBaseline = "middle";
      ctx.textAlign = job.center ? "center" : "left";
      ctx.fillText(job.text, job.textX, job.textY);
      if (job.subtitle) {
        ctx.font = "700 " + job.subtitleSize + "px Nunito, 'Segoe UI', sans-serif";
        ctx.letterSpacing = (job.subtitleSize * 0.22) + "px";
        ctx.fillStyle = job.subtitleColor;
        ctx.fillText(job.subtitle, job.textX, job.subtitleY);
      }
    }
    return canvas.toDataURL("image/png");
  };
</script></body></html>`;

app.disableHardwareAcceleration();

app
  .whenReady()
  .then(async () => {
    const win = new BrowserWindow({
      width: 1400,
      height: 1400,
      show: false,
      webPreferences: { offscreen: true, backgroundThrottling: false },
    });
    await win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
    let written = 0;
    for (const job of JOBS) {
      if (job.copyOf) {
        fs.copyFileSync(job.copyOf, job.file);
        written++;
        continue;
      }
      const payload = JSON.stringify({
        width: job.width,
        height: job.height,
        svg: job.svg ?? null,
        x: job.x,
        y: job.y,
        drawW: job.drawW,
        drawH: job.drawH,
        background: job.background ?? null,
        text: job.text ?? null,
        textX: job.textX,
        textY: job.textY,
        textSize: job.textSize,
        textColor: job.textColor,
        subtitle: job.subtitle ?? null,
        subtitleY: job.subtitleY,
        subtitleSize: job.subtitleSize,
        subtitleColor: job.subtitleColor,
        center: Boolean(job.center),
      });
      const dataUrl = await win.webContents.executeJavaScript(`window.__render(${payload})`);
      const base64 = String(dataUrl).replace(/^data:image\/png;base64,/, "");
      fs.writeFileSync(job.file, Buffer.from(base64, "base64"));
      written++;
      console.log("[brand:art]", path.relative(root, job.file));
    }
    console.log(`[brand:art] ${written} arquivos gerados a partir do SVG oficial.`);
    win.destroy();
    app.exit(0);
  })
  .catch((error) => {
    console.error("[brand:art] falhou:", error && error.message ? error.message : error);
    app.exit(1);
  });
