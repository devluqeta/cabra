import type { AppSettings } from "../../../shared/types";
import type { ProviderAdapter } from "./types";
import { OpenRouterAdapter } from "./openrouter";
import { TokenHarborAdapter } from "./tokenharbor";
import { GroqAdapter } from "./groq";
import { GoogleAdapter } from "./google";
import { OpenCodeAdapter } from "./opencode";
import { GenericAdapter, UnsupportedAdapter } from "./generic";

export class AdapterRegistry {
  private readonly specific: ProviderAdapter[] = [
    new OpenRouterAdapter(),
    new TokenHarborAdapter(),
    new GroqAdapter(),
    new GoogleAdapter(),
    new OpenCodeAdapter(),
  ];
  private readonly generic = new GenericAdapter();
  private readonly unsupported = new UnsupportedAdapter();

  resolve(providerID: string, settings: AppSettings): ProviderAdapter {
    const specific = this.specific.find((adapter) => adapter.supports(providerID, settings));
    if (specific) return specific;
    if (this.generic.supports(providerID, settings)) return this.generic;
    return this.unsupported;
  }

  refreshMs(providerID: string, settings: AppSettings): number {
    const adapter = this.resolve(providerID, settings);
    if (adapter.id === "openrouter") return settings.sync.openRouterMs;
    if (adapter.id === "tokenharbor") return settings.sync.tokenHarborMs;
    if (adapter.id === "generic") {
      const configs = settings.genericAdapters.filter((config) => config.providerID === providerID && config.enabled);
      if (configs.length) return Math.min(...configs.map((config) => config.refreshMs));
      return settings.sync.genericMs;
    }
    return adapter.defaultRefreshMs;
  }

  credentialPrefixes(providerID: string): string[] {
    const adapter = this.specific.find((item) => item.supports(providerID, EMPTY_SETTINGS));
    return adapter?.credentialPrefixes ?? [];
  }

  compatibleProviders(integrationID: string, keyPrefix: string | null): string[] {
    const providers = new Set<string>();
    for (const adapter of this.specific) {
      if (adapter.id === "opencode" || adapter.id === "groq" || adapter.id === "google" || adapter.id === "openrouter" || adapter.id === "tokenharbor") {
        if (integrationID === adapter.id) providers.add(adapter.id);
      }
      if (keyPrefix && adapter.credentialPrefixes?.some((prefix) => keyPrefix.startsWith(prefix))) {
        providers.add(adapter.id);
      }
    }
    return [...providers];
  }

  panelURL(providerID: string, settings: AppSettings): string | undefined {
    return this.resolve(providerID, settings).officialPanelURL;
  }
}

// Only used for prefix lookup before settings exist. Supports() must not rely on settings.
const EMPTY_SETTINGS = {
  genericAdapters: [],
} as unknown as AppSettings;
