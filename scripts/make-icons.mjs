/**
 * CABRA — geração oficial dos ícones do aplicativo.
 *
 * Fonte única da verdade: o SVG mestre `src/renderer/assets/brand/cabra-mark.svg`
 * (cabra de corpo inteiro, de perfil, sobre fundo vermelho sólido), rasterizado
 * por `scripts/render-brand.cjs`. O script NÃO redesenha a marca: reamostra a
 * arte com filtro de área (alta qualidade) e emite todos os formatos exigidos
 * por Windows/Electron/NSIS, além da variante da bandeja do sistema.
 *
 * Uso: npm run icons
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const resources = path.join(root, "resources");
const build = path.join(root, "build");
const publicDir = path.join(root, "public");
const brandDir = path.join(root, "src", "renderer", "assets", "brand");
for (const dir of [resources, build, publicDir, brandDir]) fs.mkdirSync(dir, { recursive: true });

const svgMaster = path.join(brandDir, "cabra-mark.svg");
const sourcePath = path.join(build, "icon-source.png");

// Regenera a arte a partir do SVG mestre sempre que o vetor estiver disponível.
if (fs.existsSync(svgMaster)) {
  let electronPath = null;
  try {
    electronPath = createRequire(import.meta.url)("electron");
  } catch {
    electronPath = null;
  }
  if (typeof electronPath === "string") {
    const render = spawnSync(electronPath, [path.join(root, "scripts", "render-brand.cjs")], {
      stdio: "inherit",
      env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: "1" },
    });
    if (render.status !== 0) {
      console.warn("Aviso: não foi possível rasterizar o SVG mestre; usando o PNG existente.");
    }
  }
}

if (!fs.existsSync(sourcePath)) {
  throw new Error(
    `Ícone oficial não encontrado em ${path.relative(root, sourcePath)}. ` +
      "Rode `npm run brand:art` para rasterizar o SVG mestre antes de gerar os ícones.",
  );
}

/* ---------------- PNG encoder ---------------- */

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function encodePng(rgba, width, height) {
  const raw = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filtro "none"
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/* ---------------- PNG decoder (8-bit, não entrelaçado) ---------------- */

function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("Arquivo não é um PNG válido.");
  let pos = 8;
  let header = null;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") {
      header = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        bitDepth: data[8],
        colorType: data[9],
        interlace: data[12],
      };
    } else if (type === "IDAT") {
      idat.push(data);
    } else if (type === "IEND") {
      break;
    }
    pos += 12 + len;
  }
  if (!header) throw new Error("PNG sem cabeçalho IHDR.");
  if (header.bitDepth !== 8 || header.interlace !== 0 || (header.colorType !== 2 && header.colorType !== 6)) {
    throw new Error(
      `PNG não suportado (bitDepth=${header.bitDepth}, colorType=${header.colorType}, interlace=${header.interlace}). ` +
        "Use um PNG RGBA/RGB de 8 bits não entrelaçado.",
    );
  }
  const { width, height, colorType } = header;
  const channels = colorType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);
  let p = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[p++];
    const line = Buffer.from(raw.subarray(p, p + stride));
    p += stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? line[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let v = line[x];
      if (filter === 1) v = (v + a) & 255;
      else if (filter === 2) v = (v + b) & 255;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        v = (v + pr) & 255;
      } else if (filter !== 0) {
        throw new Error(`Filtro PNG desconhecido: ${filter}`);
      }
      line[x] = v;
    }
    for (let x = 0; x < width; x++) {
      const si = x * channels;
      const di = (y * width + x) * 4;
      out[di] = line[si];
      out[di + 1] = line[si + 1];
      out[di + 2] = line[si + 2];
      out[di + 3] = channels === 4 ? line[si + 3] : 255;
    }
    prev = line;
  }
  return { width, height, rgba: out };
}

/* ---------------- Reamostragem por média de área ---------------- */

function resizeArea(src, sw, sh, dw, dh) {
  const out = Buffer.alloc(dw * dh * 4);
  const xr = sw / dw;
  const yr = sh / dh;
  for (let dy = 0; dy < dh; dy++) {
    const y0 = Math.floor(dy * yr);
    const y1 = Math.min(sh, Math.max(y0 + 1, Math.ceil((dy + 1) * yr)));
    for (let dx = 0; dx < dw; dx++) {
      const x0 = Math.floor(dx * xr);
      const x1 = Math.min(sw, Math.max(x0 + 1, Math.ceil((dx + 1) * xr)));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * sw + x) * 4;
          const al = src[i + 3] / 255;
          r += src[i] * al;
          g += src[i + 1] * al;
          b += src[i + 2] * al;
          a += src[i + 3];
          n++;
        }
      }
      const di = (dy * dw + dx) * 4;
      if (!n || !a) {
        out[di] = 0;
        out[di + 1] = 0;
        out[di + 2] = 0;
        out[di + 3] = 0;
        continue;
      }
      const weight = a / 255;
      out[di] = Math.round(r / weight);
      out[di + 1] = Math.round(g / weight);
      out[di + 2] = Math.round(b / weight);
      out[di + 3] = Math.round(a / n);
    }
  }
  return out;
}

/* ---------------- Remoção do fundo branco (para a bandeja) ---------------- */

function clearWhiteBackground(rgba, width, height, threshold = 242) {
  const out = Buffer.from(rgba);
  const visited = new Uint8Array(width * height);
  const isWhite = (i) => out[i] >= threshold && out[i + 1] >= threshold && out[i + 2] >= threshold;
  const stack = [];
  for (let x = 0; x < width; x++) {
    stack.push(x, 0, x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    stack.push(0, y, width - 1, y);
  }
  while (stack.length) {
    const y = stack.pop();
    const x = stack.pop();
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    const p = y * width + x;
    if (visited[p]) continue;
    visited[p] = 1;
    const i = p * 4;
    if (!isWhite(i)) continue;
    out[i + 3] = 0;
    stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
  }
  return out;
}

/* ---------------- Montagem do .ico (entradas PNG) ---------------- */

function ico(pngBuffers) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngBuffers.length, 4);
  const entries = [];
  let offset = 6 + 16 * pngBuffers.length;
  for (const { size, buffer } of pngBuffers) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += buffer.length;
    entries.push(entry);
  }
  return Buffer.concat([header, ...entries, ...pngBuffers.map((item) => item.buffer)]);
}

/* ---------------- Geração ---------------- */

const source = decodePng(fs.readFileSync(sourcePath));
console.log(`Ícone oficial: ${source.width}x${source.height}px`);

const at = (size) => resizeArea(source.rgba, source.width, source.height, size, size);
const pngAt = (size) => encodePng(at(size), size, size);

const icon512 = pngAt(512);
const icoSizes = [16, 24, 32, 48, 64, 128, 256];
const icoBuffer = ico(icoSizes.map((size) => ({ size, buffer: pngAt(size) })));

// Bandeja: variante legível, com a cabra isolada sobre transparência real.
// A identidade é preservada e o ícone continua claro em barras claras e escuras.
const traySource = path.join(build, "tray-source.png");
const trayPng = (size) =>
  fs.existsSync(traySource)
    ? (() => {
        const art = decodePng(fs.readFileSync(traySource));
        return encodePng(resizeArea(art.rgba, art.width, art.height, size, size), size, size);
      })()
    : encodePng(clearWhiteBackground(at(size), size, size), size, size);
const tray32 = trayPng(32);
const tray64 = trayPng(64);

fs.writeFileSync(path.join(resources, "icon.png"), icon512);
fs.writeFileSync(path.join(resources, "tray.png"), tray32);
fs.writeFileSync(path.join(resources, "tray@2x.png"), tray64);
fs.writeFileSync(path.join(build, "icon.png"), icon512);
fs.writeFileSync(path.join(build, "icon.ico"), icoBuffer);
fs.writeFileSync(path.join(publicDir, "icon.png"), icon512);
fs.writeFileSync(path.join(publicDir, "favicon.png"), pngAt(64));
fs.writeFileSync(path.join(brandDir, "cabra-icon.png"), icon512);
fs.writeFileSync(path.join(brandDir, "cabra-mark.png"), pngAt(256));

// Marca em uso na interface: mesma arte vetorial em PNG (o renderer usa o SVG).
console.log("Ícones oficiais gerados em resources/, build/, public/ e assets/brand/.");
