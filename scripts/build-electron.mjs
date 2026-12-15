import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const outdir = path.join(root, "dist-electron");
fs.rmSync(outdir, { recursive: true, force: true });
fs.mkdirSync(outdir, { recursive: true });

const common = {
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  external: ["electron"],
  sourcemap: false,
  minify: false,
  legalComments: "none",
  logLevel: "info",
};

await build({
  ...common,
  entryPoints: [path.join(root, "src", "main", "index.ts")],
  outfile: path.join(outdir, "main.cjs"),
});

await build({
  ...common,
  entryPoints: [path.join(root, "src", "main", "preload.ts")],
  outfile: path.join(outdir, "preload.cjs"),
});

console.log("Processos principais compilados em dist-electron/.");
