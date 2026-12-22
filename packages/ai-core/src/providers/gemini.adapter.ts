import {
  AIProviderNotConfiguredError,
  type AIGenerateOptions,
  type AIGenerateResult,
  type AIProvider,
  type AIProviderStatus,
} from '../interfaces/provider.js';

export interface GeminiAdapterConfig {
  apiKey?: string;
  defaultModel?: string;
}

/**
 * Modular Gemini provider adapter.
 * Phase 1 establishes the configuration & contract boundary;
 * Phase 3 wires live Gemini REST/SDK inference & embeddings.
 */
export class GeminiProviderAdapter implements AIProvider {
  public readonly name = 'gemini';
  public readonly defaultModel: string;
  private readonly apiKey?: string;

  constructor(config: GeminiAdapterConfig = {}) {
    this.apiKey = config.apiKey?.trim() || undefined;
    this.defaultModel = config.defaultModel?.trim() || 'gemini-2.5-flash';
  }

  public isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  public getStatus(): AIProviderStatus {
    return {
      name: this.name,
      configured: this.isConfigured(),
      defaultModel: this.defaultModel,
      capabilities: {
        chat: true,
        embeddings: true,
        streaming: true,
      },
    };
  }

  public async generateText(_options: AIGenerateOptions): Promise<AIGenerateResult> {
    if (!this.isConfigured()) {
      throw new AIProviderNotConfiguredError(this.name);
    }
    throw new Error(
      'Gemini live inference pipeline is scheduled for Phase 3 (RAG & AI Brain).'
    );
  }
}
