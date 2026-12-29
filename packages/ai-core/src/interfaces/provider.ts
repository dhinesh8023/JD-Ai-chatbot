import type { PersonalityMode, SupportedLanguage, TokenUsageStats } from '@jd-ai/shared';

export interface AIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AIGenerateOptions {
  messages: AIMessage[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  maxRetries?: number;
  signal?: AbortSignal;
  mode?: PersonalityMode;
  language?: SupportedLanguage;
}

export interface AIGenerateResult {
  content: string;
  provider: string;
  model: string;
  latencyMs: number;
  usage?: TokenUsageStats;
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
  generateTextStream?(
    options: AIGenerateOptions,
    onDelta: (chunk: string) => void
  ): Promise<AIGenerateResult>;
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

export class AIProviderRequestError extends Error {
  public readonly providerName: string;
  public readonly statusCode: number;
  public readonly code: string;
  public readonly retryable: boolean;

  constructor(params: {
    providerName: string;
    message: string;
    statusCode?: number;
    code?: string;
    retryable?: boolean;
  }) {
    super(params.message);
    this.name = 'AIProviderRequestError';
    this.providerName = params.providerName;
    this.statusCode = params.statusCode ?? 502;
    this.code = params.code ?? 'AI_PROVIDER_ERROR';
    this.retryable = Boolean(params.retryable);
  }
}
