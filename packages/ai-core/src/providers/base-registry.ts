import type { AIProvider, AIProviderStatus } from '../interfaces/provider.js';

export class AIProviderRegistry {
  private readonly providers = new Map<string, AIProvider>();
  private activeProviderName: string | null = null;

  public register(provider: AIProvider, setActive = false): void {
    this.providers.set(provider.name, provider);
    if (setActive || this.activeProviderName === null) {
      this.activeProviderName = provider.name;
    }
  }

  public setActive(name: string): void {
    if (!this.providers.has(name)) {
      throw new Error(`Cannot activate unknown AI provider "${name}".`);
    }
    this.activeProviderName = name;
  }

  public getActive(): AIProvider | null {
    if (!this.activeProviderName) return null;
    return this.providers.get(this.activeProviderName) ?? null;
  }

  public get(name: string): AIProvider | undefined {
    return this.providers.get(name);
  }

  public listStatuses(): AIProviderStatus[] {
    return Array.from(this.providers.values()).map((provider) => provider.getStatus());
  }
}
