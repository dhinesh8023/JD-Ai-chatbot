import {
  AIProviderNotConfiguredError,
  type AIGenerateOptions,
  type AIGenerateResult,
  type AIProvider,
  type AIProviderStatus,
} from '../interfaces/provider.js';

export interface OpenAIAdapterConfig {
  apiKey?: string;
  defaultModel?: string;
}

/**
 * Modular OpenAI-compatible provider adapter.
 * Ready for Phase 3 live inference without altering service consumers.
 */
export class OpenAIProviderAdapter implements AIProvider {
  public readonly name = 'openai';
  public readonly defaultModel: string;
  private readonly apiKey?: string;

  constructor(config: OpenAIAdapterConfig = {}) {
    this.apiKey = config.apiKey?.trim() || undefined;
    this.defaultModel = config.defaultModel?.trim() || 'gpt-4o-mini';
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
      'OpenAI live inference pipeline is scheduled for Phase 3 (RAG & AI Brain).'
    );
  }
}
