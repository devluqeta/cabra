/**
 * Generates src/renderer/assets/providers/brand-icons.generated.ts
 *
 * Real, locally bundled provider logos — no remote requests at runtime.
 * Sources (all licences compatible with MIT distribution):
 *   - @lobehub/icons-static-svg (MIT)  -> AI provider glyphs, single path, currentColor
 *   - local original SVG               -> proprietary providers (Token Harbor) + generic fallback
 *
 * The generated module only ships the glyphs actually referenced by the registry.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const lobehubDir = path.join(root, "node_modules", "@lobehub", "icons-static-svg", "icons");
const outFile = path.join(root, "src", "renderer", "assets", "providers", "brand-icons.generated.ts");

/** slug -> { file, title, hex }  (hex: null => inherit theme ink colour) */
const BRANDS = {
  openai: { file: "openai.svg", title: "OpenAI", hex: null },
  anthropic: { file: "anthropic.svg", title: "Anthropic", hex: "#D97757" },
  claude: { file: "claude.svg", title: "Claude", hex: "#D97757" },
  groq: { file: "groq.svg", title: "Groq", hex: "#F55036" },
  google: { file: "google.svg", title: "Google", hex: "#4285F4" },
  gemini: { file: "gemini.svg", title: "Google Gemini", hex: "#4796E3" },
  deepseek: { file: "deepseek.svg", title: "DeepSeek", hex: "#4D6BFE" },
  mistral: { file: "mistral.svg", title: "Mistral AI", hex: "#FA520F" },
  qwen: { file: "qwen.svg", title: "Qwen", hex: "#615CED" },
  xai: { file: "xai.svg", title: "xAI", hex: null },
  grok: { file: "grok.svg", title: "Grok", hex: null },
  cohere: { file: "cohere.svg", title: "Cohere", hex: "#39594D" },
  together: { file: "together.svg", title: "Together AI", hex: "#0F6FFF" },
  fireworks: { file: "fireworks.svg", title: "Fireworks AI", hex: "#5019C5" },
  cerebras: { file: "cerebras.svg", title: "Cerebras", hex: "#F15A29" },
  sambanova: { file: "sambanova.svg", title: "SambaNova", hex: "#EE7623" },
  perplexity: { file: "perplexity.svg", title: "Perplexity", hex: "#20808D" },
  openrouter: { file: "openrouter.svg", title: "OpenRouter", hex: "#6467F2" },
  huggingface: { file: "huggingface.svg", title: "Hugging Face", hex: "#FFD21E" },
  ollama: { file: "ollama.svg", title: "Ollama", hex: null },
  nvidia: { file: "nvidia.svg", title: "NVIDIA", hex: "#76B900" },
  meta: { file: "meta.svg", title: "Meta", hex: "#0866FF" },
  metaai: { file: "metaai.svg", title: "Meta AI", hex: "#0866FF" },
  microsoft: { file: "azure.svg", title: "Microsoft Azure", hex: "#0078D4" },
  azureai: { file: "azureai.svg", title: "Azure AI", hex: "#0078D4" },
  vertexai: { file: "vertexai.svg", title: "Google Vertex AI", hex: "#4285F4" },
  bedrock: { file: "bedrock.svg", title: "Amazon Bedrock", hex: "#FF9900" },
  moonshot: { file: "moonshot.svg", title: "Moonshot AI", hex: null },
  zhipu: { file: "zhipu.svg", title: "Zhipu AI", hex: "#3859FF" },
  minimax: { file: "minimax.svg", title: "MiniMax", hex: "#E73562" },
  baidu: { file: "baidu.svg", title: "Baidu", hex: "#2932E1" },
  bytedance: { file: "bytedance.svg", title: "ByteDance", hex: "#325AB4" },
  doubao: { file: "doubao.svg", title: "Doubao", hex: "#325AB4" },
  replicate: { file: "replicate.svg", title: "Replicate", hex: null },
  stability: { file: "stability.svg", title: "Stability AI", hex: "#FF6200" },
  ai21: { file: "ai21.svg", title: "AI21 Labs", hex: "#E62B1E" },
  voyage: { file: "voyage.svg", title: "Voyage AI", hex: "#0B7285" },
  siliconcloud: { file: "siliconcloud.svg", title: "SiliconCloud", hex: "#6E29F6" },
  githubcopilot: { file: "githubcopilot.svg", title: "GitHub Copilot", hex: null },
  openwebui: { file: "openwebui.svg", title: "Open WebUI", hex: null },
  lmstudio: { file: "lmstudio.svg", title: "LM Studio", hex: "#5A4CFF" },
};

/** Original, project-owned glyphs (not third-party marks). */
const CUSTOM = {
  tokenharbor: {
    title: "Token Harbor",
    hex: "#2FC5AC",
    viewBox: "0 0 24 24",
    body: `<path fill="currentColor" d="M12 2.2a2.4 2.4 0 0 0-1.55.57L5.1 7.03a2.4 2.4 0 0 0-.9 1.86v6.22c0 .74.34 1.44.9 1.86l5.35 4.26a2.4 2.4 0 0 0 3.1 0l5.35-4.26c.56-.42.9-1.12.9-1.86V8.89c0-.74-.34-1.44-.9-1.86l-5.35-4.26A2.4 2.4 0 0 0 12 2.2Zm0 2.6 4.6 3.66v5.08L12 17.2l-4.6-3.66V8.46L12 4.8Z"/><circle fill="currentColor" cx="12" cy="11" r="1.85"/>`,
  },
  opencode: {
    title: "OpenCode",
    hex: "#8B7BFF",
    viewBox: "0 0 24 24",
    body: `<path fill="currentColor" d="M9.4 2.6a1.1 1.1 0 0 0-1.1 1.1v2.05a6.6 6.6 0 0 0-1.66 1.05L4.6 5.55a1.1 1.1 0 1 0-1.3 1.76l2.03 1.5a6.6 6.6 0 0 0 0 3.38l-2.03 1.5a1.1 1.1 0 1 0 1.3 1.76l2.04-1.5a6.6 6.6 0 0 0 1.66 1.05v2.04a1.1 1.1 0 0 0 2.2 0v-1.72a6.6 6.6 0 0 0 3 0v1.72a1.1 1.1 0 0 0 2.2 0V16.5a6.6 6.6 0 0 0 1.66-1.05l2.04 1.5a1.1 1.1 0 1 0 1.3-1.76l-2.03-1.5a6.6 6.6 0 0 0 0-3.38l2.03-1.5a1.1 1.1 0 1 0-1.3-1.76l-2.04 1.5A6.6 6.6 0 0 0 15.8 5.75V3.7a1.1 1.1 0 0 0-2.2 0v1.72a6.6 6.6 0 0 0-3 0V3.7a1.1 1.1 0 0 0-1.2-1.1Zm2.6 5.3a4.1 4.1 0 1 1 0 8.2 4.1 4.1 0 0 1 0-8.2Zm0 2.4a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4Z"/>`,
  },
  generic: {
    title: "Provedor de IA",
    hex: null,
    viewBox: "0 0 24 24",
    body: `<path fill="currentColor" d="M12 2.6c-2.1 0-3.9 1.2-4.9 3l-3.1.9a1.4 1.4 0 0 0-1 1.34v8.32a1.4 1.4 0 0 0 1 1.34l3.1.9c1 1.8 2.8 3 4.9 3s3.9-1.2 4.9-3l3.1-.9a1.4 1.4 0 0 0 1-1.34V7.84a1.4 1.4 0 0 0-1-1.34l-3.1-.9c-1-1.8-2.8-3-4.9-3Zm0 2.4c1.05 0 1.98.54 2.5 1.36l-2.5.72-2.5-.72A2.88 2.88 0 0 1 12 5Zm-5.3 3.32 2.9.84v3.68l-2.9-1.68V8.32Zm10.6 0v2.84l-2.9 1.68v-3.68l2.9-.84ZM12 12.05l2.35 1.36-2.35 1.36-2.35-1.36L12 12.05Zm-5.3 3.5 2.9 1.68v2.36a2.88 2.88 0 0 1-2.9-2.96v-1.08Zm10.6 0v1.08a2.88 2.88 0 0 1-2.9 2.96v-2.36l2.9-1.68Z"/>`,
  },
};

function readBody(file) {
  const raw = fs.readFileSync(path.join(lobehubDir, file), "utf8");
  const match = raw.match(/<svg[^>]*>([\s\S]*?)<\/svg>/);
  if (!match) throw new Error(`Não foi possível localizar o conteúdo de ${file}`);
  const inner = match[1]
    .replace(/<title>[\s\S]*?<\/title>/g, "")
    .replace(/\s+fill="(?!currentColor)[^"]*"/g, "")
    .replace(/\s+fill-rule="[^"]*"/g, "")
    .replace(/\s+clip-rule="[^"]*"/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return inner;
}

const entries = [];
for (const [slug, meta] of Object.entries(BRANDS)) {
  entries.push({
    slug,
    title: meta.title,
    hex: meta.hex,
    viewBox: "0 0 24 24",
    body: readBody(meta.file),
  });
}
for (const [slug, meta] of Object.entries(CUSTOM)) {
  entries.push({ slug, title: meta.title, hex: meta.hex, viewBox: meta.viewBox, body: meta.body.replace(/\s+/g, " ").trim() });
}

const banner = `/* AUTO-GERADO por scripts/build-brand-icons.mjs — não editar manualmente.
 * Logos de marca reais, empacotados localmente (nenhuma requisição em tempo de execução).
 * Fontes: @lobehub/icons-static-svg (MIT) e glifos originais do próprio Cabra.
 */`;

const body = `${banner}
export interface BrandIconAsset {
  /** Identificador estável da marca. */
  slug: string;
  /** Título legível (fallback de acessibilidade). */
  title: string;
  /** Cor oficial da marca; \`null\` reaproveita a cor de tinta do tema. */
  hex: string | null;
  /** viewBox do SVG de origem. */
  viewBox: string;
  /** Conteúdo interno do SVG (paths). */
  body: string;
}

export const BRAND_ICON_ASSETS: Record<string, BrandIconAsset> = {
${entries
  .map(
    (e) =>
      `  ${JSON.stringify(e.slug)}: { slug: ${JSON.stringify(e.slug)}, title: ${JSON.stringify(e.title)}, hex: ${
        e.hex ? JSON.stringify(e.hex) : "null"
      }, viewBox: ${JSON.stringify(e.viewBox)}, body: ${JSON.stringify(e.body)} },`,
  )
  .join("\n")}
};
`;

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, body);
console.log(`Brand icons: ${entries.length} glifos gerados em ${path.relative(root, outFile)}`);
