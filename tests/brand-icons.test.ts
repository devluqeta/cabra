import { describe, expect, it } from "vitest";
import { BRAND_ICON_ASSETS } from "../src/renderer/assets/providers/brand-icons.generated";
import { brandAsset, brandHex, GENERIC_BRAND_SLUG, resolveBrandSlug } from "../src/renderer/lib/brands";

describe("Iconografia de provedores (BrandIcon)", () => {
  it("resolve os IDs técnicos dos adaptadores para marcas reais", () => {
    expect(resolveBrandSlug("openrouter")).toBe("openrouter");
    expect(resolveBrandSlug("groq")).toBe("groq");
    expect(resolveBrandSlug("google")).toBe("google");
    expect(resolveBrandSlug("openai")).toBe("openai");
    expect(resolveBrandSlug("anthropic")).toBe("anthropic");
    expect(resolveBrandSlug("tokenharbor")).toBe("tokenharbor");
    expect(resolveBrandSlug("opencode")).toBe("opencode");
  });

  it("resolve por aliases e nomes apresentados (normalizado, sem acentos)", () => {
    expect(resolveBrandSlug("x", "Claude 3.5 Sonnet")).toBe("claude");
    expect(resolveBrandSlug(undefined, "Google AI Studio")).toBe("google");
    expect(resolveBrandSlug(undefined, "Gemini 2.5 Pro")).toBe("gemini");
    expect(resolveBrandSlug(undefined, "Mistral AI")).toBe("mistral");
    expect(resolveBrandSlug(undefined, "xAI Grok")).toBe("xai");
    expect(resolveBrandSlug(undefined, "DeepSeek Chat")).toBe("deepseek");
    expect(resolveBrandSlug(undefined, "Qwen 3")).toBe("qwen");
    expect(resolveBrandSlug(undefined, "Llama 4 (Meta)")).toBe("meta");
    expect(resolveBrandSlug(undefined, "GitHub Copilot")).toBe("githubcopilot");
    expect(resolveBrandSlug(undefined, "Amazon Bedrock")).toBe("bedrock");
  });

  it("usa o glifo genérico quando não há marca identificável", () => {
    expect(resolveBrandSlug("orcarouter")).toBe(GENERIC_BRAND_SLUG);
    expect(resolveBrandSlug("zro")).toBe(GENERIC_BRAND_SLUG);
    expect(resolveBrandSlug("provedor-desconhecido-xyz")).toBe(GENERIC_BRAND_SLUG);
    expect(resolveBrandSlug("")).toBe(GENERIC_BRAND_SLUG);
  });

  it("nunca cai em iniciais: todo glifo possui geometria vetorial real", () => {
    for (const asset of Object.values(BRAND_ICON_ASSETS)) {
      expect(asset.viewBox).toMatch(/^0 0 \d+ \d+$/);
      expect(asset.body.length).toBeGreaterThan(20);
      // Glifos são SVG (path/circle/ellipse), nunca texto.
      expect(asset.body).not.toContain("<text");
      expect(/<(path|circle|ellipse|rect|polygon)/.test(asset.body)).toBe(true);
    }
  });

  it("associa cores oficiais ou herda a tinta do tema", () => {
    expect(brandHex("groq")).toBe("#F55036");
    expect(brandHex("deepseek")).toBe("#4D6BFE");
    expect(brandHex("openai")).toBeNull();
    expect(brandAsset(GENERIC_BRAND_SLUG).hex).toBeNull();
  });

  it("cobre todas as marcas referenciadas pelo registry", () => {
    const referenced = ["openrouter", "groq", "google", "gemini", "openai", "anthropic", "claude", "deepseek", "mistral", "qwen", "xai", "cohere", "together", "fireworks", "cerebras", "sambanova", "perplexity", "huggingface", "ollama", "nvidia", "meta", "tokenharbor", "opencode", "bedrock", "azureai", "githubcopilot"];
    for (const slug of referenced) {
      expect(BRAND_ICON_ASSETS[slug], `glifo ausente: ${slug}`).toBeTruthy();
    }
  });
});
