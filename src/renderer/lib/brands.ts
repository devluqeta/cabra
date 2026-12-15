import { BRAND_ICON_ASSETS, type BrandIconAsset } from "@/assets/providers/brand-icons.generated";

export const GENERIC_BRAND_SLUG = "generic";

/** Slugs que possuem glifo real empacotado localmente. */
export type BrandSlug = keyof typeof BRAND_ICON_ASSETS;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Aliases resolvidos por ID técnico do adaptador OU pelo nome apresentado.
 * Comparações são feitas sobre uma versão normalizada (minúsculas, sem acentos
 * nem pontuação), nunca apenas pela string bruta do nome.
 * A ordem importa: padrões mais específicos vêm primeiro.
 */
const ALIASES: Array<[RegExp, BrandSlug]> = [
  [/\bvertex(ai)?\b/, "vertexai"],
  [/\bbedrock\b|\baws\b|\bamazon\b/, "bedrock"],
  [/\bazure(ai)?\b|\bmicrosoft\b|\bcopilot\b.*\bazure\b/, "azureai"],
  [/\bgithub\b.*\bcopilot\b|\bcopilot\b|\bgithubcopilot\b/, "githubcopilot"],
  [/\bopenrouter\b/, "openrouter"],
  [/\btoken\s?harbor\b|\btokenharbor\b/, "tokenharbor"],
  [/\bopencode\b/, "opencode"],
  [/\bgroq\b/, "groq"],
  [/\bgemini\b|\bbard\b/, "gemini"],
  [/\bvertex\b/, "vertexai"],
  [/\bgoogle\b|\bgoogleai\b|\bai\s?studio\b|\bpalm\b|\bgemma\b/, "google"],
  [/\bopenai\b|\bchatgpt\b|\bgpt\b|\bo1\b|\bo3\b|\bo4\b/, "openai"],
  [/\bclaude\b/, "claude"],
  [/\banthropic\b/, "anthropic"],
  [/\bdeepseek\b/, "deepseek"],
  [/\bmistral\b|\bcodestral\b|\bmixtral\b/, "mistral"],
  [/\bxai\b|\bgrok\b/, "xai"],
  [/\bqwen\b|\btongyi\b|\bqwq\b/, "qwen"],
  [/\bcohere\b|\bcommand\b/, "cohere"],
  [/\btogether\b/, "together"],
  [/\bfireworks\b/, "fireworks"],
  [/\bcerebras\b/, "cerebras"],
  [/\bsambanova\b/, "sambanova"],
  [/\bperplexity\b|\bsonar\b/, "perplexity"],
  [/\bhugging\s?face\b|\bhuggingface\b|\bhf\b/, "huggingface"],
  [/\bollama\b/, "ollama"],
  [/\bnvidia\b|\bnemotron\b/, "nvidia"],
  [/\bmeta\b|\bllama\b/, "meta"],
  [/\bmoonshot\b|\bkimi\b/, "moonshot"],
  [/\bzhipu\b|\bglm\b|\bchatglm\b|\bbigmodel\b/, "zhipu"],
  [/\bminimax\b|\babab\b/, "minimax"],
  [/\bbaidu\b|\bernie\b|\bwenxin\b/, "baidu"],
  [/\bbytedance\b|\bdoubao\b|\bvolcengine\b|\bseed\b/, "bytedance"],
  [/\breplicate\b/, "replicate"],
  [/\bstability\b|\bstable\s?diffusion\b/, "stability"],
  [/\bai21\b/, "ai21"],
  [/\bvoyage\b/, "voyage"],
  [/\bsilicon\s?(cloud|flow)\b|\bsiliconcloud\b/, "siliconcloud"],
  [/\bopen\s?webui\b|\bopenwebui\b/, "openwebui"],
  [/\blm\s?studio\b|\blmstudio\b/, "lmstudio"],
  [/\bgit\s?hub\b/, "githubcopilot"],
  [/\bvercel\b/, "generic"],
];

const cache = new Map<string, BrandSlug>();

/** Resolve o slug de marca a partir do ID do adaptador e/ou nome apresentado. */
export function resolveBrandSlug(providerID?: string | null, name?: string | null): BrandSlug {
  const id = (providerID ?? "").trim();
  const key = `${normalize(id)}|${normalize(name ?? "")}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const haystack = normalize(`${id} ${name ?? ""}`);
  let resolved: BrandSlug = GENERIC_BRAND_SLUG;
  if (haystack) {
    // ID técnico exato tem prioridade.
    const direct = normalize(id).replace(/ /g, "");
    if (direct && direct in BRAND_ICON_ASSETS) {
      resolved = direct as BrandSlug;
    } else {
      for (const [pattern, slug] of ALIASES) {
        if (pattern.test(haystack)) {
          resolved = slug;
          break;
        }
      }
    }
  }
  cache.set(key, resolved);
  return resolved;
}

export function brandAsset(slug: string): BrandIconAsset {
  return BRAND_ICON_ASSETS[slug] ?? BRAND_ICON_ASSETS[GENERIC_BRAND_SLUG];
}

export function brandTitle(slug: string): string {
  return brandAsset(slug).title;
}

export function brandHex(slug: string): string | null {
  return brandAsset(slug).hex;
}

/** Nome curto exibido quando não há rótulo humano disponível. */
export function providerLabel(providerID: string, name?: string): string {
  const trimmed = (name ?? "").trim();
  if (trimmed) return trimmed;
  return providerID;
}
