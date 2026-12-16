import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (relative: string) => fs.readFileSync(path.join(root, relative));
const readText = (relative: string) => read(relative).toString("utf8");
const exists = (relative: string) => fs.existsSync(path.join(root, relative));

function pngInfo(relative: string): { width: number; height: number; colorType: number } {
  const buffer = read(relative);
  expect(buffer.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
    colorType: buffer[25],
  };
}

function icoSizes(relative: string): number[] {
  const buffer = read(relative);
  expect(buffer.readUInt16LE(0)).toBe(0);
  expect(buffer.readUInt16LE(2)).toBe(1);
  const count = buffer.readUInt16LE(4);
  const sizes: number[] = [];
  for (let index = 0; index < count; index++) {
    const offset = 6 + index * 16;
    const width = buffer[offset];
    sizes.push(width === 0 ? 256 : width);
  }
  return sizes;
}

describe("Marca Cabra 3.2 — cabra de corpo inteiro sobre fundo vermelho", () => {
  it("mantém o SVG mestre com a cabra inteira, de perfil, sobre vermelho sólido", () => {
    const svg = readText("src/renderer/assets/brand/cabra-mark.svg");
    expect(svg).toContain("viewBox=\"0 0 512 512\"");
    // fundo vermelho sólido oficial
    expect(svg).toContain("#E5092F");
    // cabra branca com contorno preto
    expect(svg).toContain("#FFFFFF");
    expect(svg).toContain("#000000");
    // corpo inteiro: quatro patas, chifres, orelha, barba, cauda e coleira
    expect(svg).toContain("cauda");
    expect(svg).toContain("barba");
    expect(svg).toContain("orelha");
    expect(svg).toContain("chifre");
    expect(svg).toContain("coleira");
    const legs = svg.match(/<rect x="\d+" y="2\d\d" width="\d+" height="1\d\d"/g) ?? [];
    expect(legs.length, "as quatro patas devem existir").toBeGreaterThanOrEqual(4);
    // nenhum texto dentro da arte
    expect(svg).not.toContain("<text");
    // nenhuma cor da identidade antiga
    for (const legacy of ["#00a859", "#58cc02", "#ffd400", "#0064d0", "#1cb0f6", "#000437"]) {
      expect(svg.toLowerCase()).not.toContain(legacy);
    }
  });

  it("usa o vetor oficial no componente de marca, não a arte antiga", () => {
    const mark = readText("src/renderer/components/brand/cabra-mark.tsx");
    expect(mark).toContain("assets/brand/cabra-mark.svg");
    expect(mark).not.toContain("assets/brand/cabra-icon.png");
    expect(mark.toLowerCase()).toContain("cabra de corpo inteiro");
  });

  it("gera o PNG de origem e o .ico com todas as resoluções exigidas", () => {
    expect(exists("build/icon-source.png")).toBe(true);
    const source = pngInfo("build/icon-source.png");
    expect(source.width).toBe(1024);
    expect(source.height).toBe(1024);

    expect(exists("build/icon.ico")).toBe(true);
    const sizes = icoSizes("build/icon.ico");
    for (const size of [16, 24, 32, 48, 64, 128, 256]) {
      expect(sizes, `resolução ausente no .ico: ${size}`).toContain(size);
    }
  });

  it("publica os assets do aplicativo, do instalador e do favicon", () => {
    for (const file of [
      "resources/icon.png",
      "resources/tray.png",
      "resources/tray@2x.png",
      "build/icon.png",
      "public/icon.png",
      "public/favicon.png",
      "src/renderer/assets/brand/cabra-icon.png",
      "src/renderer/assets/brand/cabra-mark.png",
      "src/renderer/assets/brand/cabra-logo-light.png",
      "src/renderer/assets/brand/cabra-logo-dark.png",
      "docs/images/icon-1024.png",
      "docs/images/cabra-logo-light.png",
      "docs/images/cabra-logo-dark.png",
      "docs/images/cabra-splash.png",
    ]) {
      expect(exists(file), `asset ausente: ${file}`).toBe(true);
    }
    const tray = pngInfo("resources/tray.png");
    expect(tray.width).toBe(32);
    expect(tray.height).toBe(32);
    expect(tray.colorType, "a bandeja precisa de transparência real").toBe(6);
  });

  it("usa o novo ícone no Electron, na janela, na bandeja e no instalador", () => {
    const main = readText("src/main/index.ts");
    expect(main).toContain('findResource("icon.png")');
    expect(main).toContain('findResource(process.platform === "win32" ? "tray.png" : "tray@2x.png")');
    expect(main).toContain('backgroundColor: "#090909"');
    expect(main).not.toContain("#04140d");

    const builder = readText("electron-builder.yml");
    expect(builder).toContain("build/icon.ico");
    expect(builder).toContain("Cabra-${version}-Setup.${ext}");

    const html = readText("index.html");
    expect(html).toContain("./favicon.png");
    expect(html).toContain('content="#ffffff"');
  });

  it("mantém o mascote oficial e as paletas da biblioteca em vermelho e neutro", () => {
    const mascotsPage = readText("src/renderer/pages/mascots.tsx");
    expect(mascotsPage).toContain("CabraMascot");
    const mascots = readText("src/renderer/components/mascots/mascots.tsx");
    const palettes = mascots.match(/palette: \{ body: "#[0-9a-fA-F]{6}"[^}]+\}/g) ?? [];
    expect(palettes.length).toBe(8);
    for (const palette of palettes) {
      const hexes = palette.match(/#[0-9a-fA-F]{6}/g) ?? [];
      expect(hexes.length).toBe(4);
      for (const hex of hexes) {
        const value = hex.toLowerCase();
        const allowed = [
          "#000000",
          "#090909",
          "#121212",
          "#1b1b1b",
          "#262626",
          "#3d3d3d",
          "#777777",
          "#b8b8b8",
          "#e5092f",
          "#b80020",
          "#780014",
          "#ff1738",
          "#ff5269",
          "#ffe3e8",
          "#ffc9d3",
          "#ff7a93",
          "#ffffff",
        ];
        expect(allowed, `cor fora da paleta na mascote: ${hex}`).toContain(value);
      }
    }
  });

  it("identifica o produto e a versão nos metadados", () => {
    const pkg = JSON.parse(readText("package.json"));
    expect(pkg.productName).toBe("Cabra");
    expect(pkg.version).toBe("3.3.0");
    expect(pkg.scripts["brand:art"]).toBeTruthy();
    const builder = readText("electron-builder.yml");
    expect(builder).toContain("appId: com.devluqeta.opencodecontrolcenter");
    expect(builder).toContain("deleteAppDataOnUninstall: false");
  });
});
