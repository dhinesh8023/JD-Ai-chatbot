import type { PersonalityMode, SupportedLanguage } from '@jd-ai/shared';

export interface AIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AIGenerateOptions {
  messages: AIMessage[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  mode?: PersonalityMode;
  language?: SupportedLanguage;
}

export interface AIGenerateResult {
  content: string;
  provider: string;
  model: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
}

export interface AIProviderStatus {
  name: string;
  configured: boolean;
  defaultModel: string;
  capabilities: {
    chat: boolean;
    embeddings: boolean;
    streaming: boolean;
  };
}

export interface AIProvider {
  readonly name: string;
  readonly defaultModel: string;
  isConfigured(): boolean;
  getStatus(): AIProviderStatus;
  generateText(options: AIGenerateOptions): Promise<AIGenerateResult>;
  generateEmbedding?(text: string): Promise<number[]>;
}

export class AIProviderNotConfiguredError extends Error {
  public readonly providerName: string;

  constructor(providerName: string, message?: string) {
    super(
      message ??
        `AI provider "${providerName}" is not configured yet. Set the required API key in backend environment variables to enable live inference.`
    );
    this.name = 'AIProviderNotConfiguredError';
    this.providerName = providerName;
  }
}
