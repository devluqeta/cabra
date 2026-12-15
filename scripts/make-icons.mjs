import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const root = process.cwd();
const resources = path.join(root, "resources");
const build = path.join(root, "build");
fs.mkdirSync(resources, { recursive: true });
fs.mkdirSync(build, { recursive: true });
fs.mkdirSync(path.join(root, "public"), { recursive: true });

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

function distanceToRoundedRect(x, y, left, top, right, bottom, radius) {
  const cx = Math.max(left + radius, Math.min(x, right - radius));
  const cy = Math.max(top + radius, Math.min(y, bottom - radius));
  const dx = x - cx;
  const dy = y - cy;
  const inside = x >= left && x <= right && y >= top && y <= bottom;
  if (inside) {
    const qx = Math.max(left + radius - x, 0, x - (right - radius));
    const qy = Math.max(top + radius - y, 0, y - (bottom - radius));
    return Math.sqrt(qx * qx + qy * qy) - radius;
  }
  return Math.sqrt(dx * dx + dy * dy);
}

function render(size, options = {}) {
  const pixels = Buffer.alloc(size * size * 4, 0);
  const scale = size / 512;
  const bgTop = [24, 26, 33];
  const bgBottom = [10, 11, 15];
  const accentA = [124, 92, 255];
  const accentB = [79, 125, 255];
  const accentC = [56, 208, 170];
  const inset = size * 0.055;
  const radius = size * 0.235;
  const panelTop = size * 0.292;
  const panelBottom = size * 0.708;
  const panelLeft = size * 0.212;
  const panelRight = size * 0.788;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const d = distanceToRoundedRect(x + 0.5, y + 0.5, inset, inset, size - inset, size - inset, radius);
      const alpha = Math.max(0, Math.min(1, 0.5 - d));
      if (alpha <= 0) continue;
      const v = y / size;
      const breathe = 0.86 + 0.14 * Math.sin((x / size) * Math.PI);
      const bg = [
        Math.round((bgTop[0] * (1 - v) + bgBottom[0] * v) * breathe),
        Math.round((bgTop[1] * (1 - v) + bgBottom[1] * v) * breathe),
        Math.round((bgTop[2] * (1 - v) + bgBottom[2] * v) * breathe),
      ];
      let color = bg;
      const panelD = distanceToRoundedRect(x + 0.5, y + 0.5, panelLeft, panelTop, panelRight, panelBottom, size * 0.085);
      if (panelD < 0) {
        const glow = 0.9 + 0.1 * Math.sin(((x + y) / size) * Math.PI * 2);
        color = [Math.round(18 * glow), Math.round(20 * glow), Math.round(27 * glow)];
      }
      const barHeight = size * 0.052;
      const barX = panelLeft + size * 0.068;
      const barWidth = size * 0.355;
      const bars = [
        { y: panelTop + size * 0.108, fraction: 0.72, color: accentA },
        { y: panelTop + size * 0.203, fraction: 0.5, color: accentB },
        { y: panelTop + size * 0.298, fraction: 0.86, color: accentC },
      ];
      for (const bar of bars) {
        const bd = distanceToRoundedRect(
          x + 0.5,
          y + 0.5,
          barX,
          bar.y,
          barX + barWidth,
          bar.y + barHeight,
          barHeight / 2,
        );
        if (bd < 0) {
          const t = Math.max(0, Math.min(1, (x - barX) / (barWidth * bar.fraction)));
          const start = [37, 39, 50];
          color = [
            Math.round(start[0] * (1 - t) + bar.color[0] * t),
            Math.round(start[1] * (1 - t) + bar.color[1] * t),
            Math.round(start[2] * (1 - t) + bar.color[2] * t),
          ];
        }
      }
      const dotX = panelRight - size * 0.105;
      for (const [i, bar] of bars.entries()) {
        const dotY = bar.y + barHeight / 2;
        const dotR = size * (i === 2 ? 0.033 : 0.026);
        const dx = x + 0.5 - dotX;
        const dy = y + 0.5 - dotY;
        const dd = Math.sqrt(dx * dx + dy * dy) - dotR;
        if (dd < 0) color = bar.color;
      }
      const sheen = Math.max(0, (1 - y / size) * 0.05);
      pixels[idx] = Math.min(255, Math.round(color[0] + sheen * 255));
      pixels[idx + 1] = Math.min(255, Math.round(color[1] + sheen * 255));
      pixels[idx + 2] = Math.min(255, Math.round(color[2] + sheen * 255));
      pixels[idx + 3] = Math.round(alpha * 255);
    }
  }
  if (options.monochrome) {
    for (let i = 0; i < size * size; i++) {
      const idx = i * 4;
      const lum = (pixels[idx] + pixels[idx + 1] + pixels[idx + 2]) / 3;
      pixels[idx] = 255;
      pixels[idx + 1] = 255;
      pixels[idx + 2] = 255;
      pixels[idx + 3] = Math.round((pixels[idx + 3] / 255) * Math.max(0, Math.min(255, (lum - 8) * 2.2)));
    }
  }
  return pixels;
}

function png(size, options) {
  const pixels = render(size, options);
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function ico(pngBuffer, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size;
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(pngBuffer.length, 8);
  entry.writeUInt32LE(22, 12);
  return Buffer.concat([header, entry, pngBuffer]);
}

const icon512 = png(512);
const icon256 = png(256);
const tray = png(32, { monochrome: true });
const trayLarge = png(64, { monochrome: true });
fs.writeFileSync(path.join(resources, "icon.png"), icon512);
fs.writeFileSync(path.join(resources, "tray.png"), tray);
fs.writeFileSync(path.join(resources, "tray@2x.png"), trayLarge);
fs.writeFileSync(path.join(build, "icon.png"), icon512);
fs.writeFileSync(path.join(build, "icon.ico"), ico(icon256, 256));
fs.writeFileSync(path.join(root, "public", "icon.png"), icon512);
console.log("Ícones gerados em resources/, build/ e public/.");
