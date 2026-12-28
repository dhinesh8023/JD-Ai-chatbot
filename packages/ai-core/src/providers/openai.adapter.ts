import {
  AIProviderNotConfiguredError,
  AIProviderRequestError,
  type AIGenerateOptions,
  type AIGenerateResult,
  type AIProvider,
  type AIProviderStatus,
} from '../interfaces/provider.js';

export interface OpenAIAdapterConfig {
  apiKey?: string;
  defaultModel?: string;
  baseUrl?: string;
  defaultTimeoutMs?: number;
  defaultMaxRetries?: number;
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export class OpenAIProviderAdapter implements AIProvider {
  public readonly name = 'openai';
  public readonly defaultModel: string;
  private readonly apiKey?: string;
  private readonly baseUrl: string;
  private readonly defaultTimeoutMs: number;
  private readonly defaultMaxRetries: number;

  constructor(config: OpenAIAdapterConfig = {}) {
    this.apiKey = config.apiKey?.trim() || undefined;
    this.defaultModel = config.defaultModel?.trim() || 'gpt-4o-mini';
    this.baseUrl = (config.baseUrl?.trim() || 'https://api.openai.com/v1').replace(
      /\/$/,
      ''
    );
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? 15_000;
    this.defaultMaxRetries = config.defaultMaxRetries ?? 2;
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

  public async generateText(options: AIGenerateOptions): Promise<AIGenerateResult> {
    if (!this.isConfigured() || !this.apiKey) {
      throw new AIProviderNotConfiguredError(this.name);
    }

    const model = options.model?.trim() || this.defaultModel;
    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;
    const maxRetries = Math.max(0, options.maxRetries ?? this.defaultMaxRetries);
    const endpoint = `${this.baseUrl}/chat/completions`;

    const payload = {
      model,
      messages: options.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      temperature: options.temperature ?? 0.3,
      max_tokens: options.maxTokens ?? 1024,
    };

    let lastError: AIProviderRequestError | null = null;
    const startedAt = Date.now();

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        clearTimeout(timer);

        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          const retryable = isRetryableStatus(response.status);
          const error = new AIProviderRequestError({
            providerName: this.name,
            statusCode: response.status,
            code: `OPENAI_HTTP_${response.status}`,
            retryable,
            message: `OpenAI API returned ${response.status}: ${errBody.slice(0, 300) || response.statusText}`,
          });

          if (!retryable || attempt === maxRetries) {
            throw error;
          }
          lastError = error;
          await sleep(250 * Math.pow(2, attempt));
          continue;
        }

        const data = (await response.json()) as {
          model?: string;
          choices?: Array<{ message?: { content?: string } }>;
          usage?: {
            prompt_tokens?: number;
            completion_tokens?: number;
            total_tokens?: number;
          };
        };

        const text = data.choices?.[0]?.message?.content?.trim() ?? '';
        if (!text) {
          throw new AIProviderRequestError({
            providerName: this.name,
            statusCode: 502,
            code: 'OPENAI_EMPTY_RESPONSE',
            retryable: false,
            message: 'OpenAI returned an empty response.',
          });
        }

        return {
          content: text,
          provider: this.name,
          model: data.model ?? model,
          latencyMs: Date.now() - startedAt,
          usage: data.usage
            ? {
                promptTokens: data.usage.prompt_tokens,
                completionTokens: data.usage.completion_tokens,
                totalTokens: data.usage.total_tokens,
              }
            : undefined,
        };
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof AIProviderRequestError) {
          if (!err.retryable || attempt === maxRetries) throw err;
          lastError = err;
        } else {
          const isTimeout =
            err instanceof Error &&
            (err.name === 'AbortError' || err.name === 'TimeoutError');
          const reqErr = new AIProviderRequestError({
            providerName: this.name,
            statusCode: isTimeout ? 504 : 502,
            code: isTimeout ? 'OPENAI_TIMEOUT' : 'OPENAI_NETWORK_ERROR',
            retryable: true,
            message: isTimeout
              ? `OpenAI request timed out after ${timeoutMs}ms.`
              : err instanceof Error
                ? err.message
                : 'OpenAI network request failed.',
          });
          if (attempt === maxRetries) throw reqErr;
          lastError = reqErr;
        }

        await sleep(250 * Math.pow(2, attempt));
      }
    }

    throw (
      lastError ??
      new AIProviderRequestError({
        providerName: this.name,
        message: 'OpenAI inference failed after retries.',
      })
    );
  }
}
