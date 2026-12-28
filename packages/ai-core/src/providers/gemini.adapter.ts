import {
  AIProviderNotConfiguredError,
  AIProviderRequestError,
  type AIGenerateOptions,
  type AIGenerateResult,
  type AIProvider,
  type AIProviderStatus,
} from '../interfaces/provider.js';

export interface GeminiAdapterConfig {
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

export class GeminiProviderAdapter implements AIProvider {
  public readonly name = 'gemini';
  public readonly defaultModel: string;
  private readonly apiKey?: string;
  private readonly baseUrl: string;
  private readonly defaultTimeoutMs: number;
  private readonly defaultMaxRetries: number;

  constructor(config: GeminiAdapterConfig = {}) {
    this.apiKey = config.apiKey?.trim() || undefined;
    this.defaultModel = config.defaultModel?.trim() || 'gemini-2.5-flash';
    this.baseUrl = (
      config.baseUrl?.trim() || 'https://generativelanguage.googleapis.com/v1beta'
    ).replace(/\/$/, '');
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

    const systemParts = options.messages
      .filter((m) => m.role === 'system')
      .map((m) => ({ text: m.content }));

    const contents = options.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    const endpoint = `${this.baseUrl}/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const payload = {
      ...(systemParts.length > 0 ? { systemInstruction: { parts: systemParts } } : {}),
      contents,
      generationConfig: {
        temperature: options.temperature ?? 0.3,
        maxOutputTokens: options.maxTokens ?? 1024,
      },
    };

    let lastError: AIProviderRequestError | null = null;
    const startedAt = Date.now();

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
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
            code: `GEMINI_HTTP_${response.status}`,
            retryable,
            message: `Gemini API returned ${response.status}: ${errBody.slice(0, 300) || response.statusText}`,
          });

          if (!retryable || attempt === maxRetries) {
            throw error;
          }
          lastError = error;
          await sleep(250 * Math.pow(2, attempt));
          continue;
        }

        const data = (await response.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
            finishReason?: string;
          }>;
          usageMetadata?: {
            promptTokenCount?: number;
            candidatesTokenCount?: number;
            totalTokenCount?: number;
          };
        };

        const text =
          data.candidates?.[0]?.content?.parts
            ?.map((p) => p.text ?? '')
            .join('')
            .trim() ?? '';

        if (!text) {
          throw new AIProviderRequestError({
            providerName: this.name,
            statusCode: 502,
            code: 'GEMINI_EMPTY_RESPONSE',
            retryable: false,
            message: 'Gemini returned an empty response.',
          });
        }

        return {
          content: text,
          provider: this.name,
          model,
          latencyMs: Date.now() - startedAt,
          usage: data.usageMetadata
            ? {
                promptTokens: data.usageMetadata.promptTokenCount,
                completionTokens: data.usageMetadata.candidatesTokenCount,
                totalTokens: data.usageMetadata.totalTokenCount,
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
            code: isTimeout ? 'GEMINI_TIMEOUT' : 'GEMINI_NETWORK_ERROR',
            retryable: true,
            message: isTimeout
              ? `Gemini request timed out after ${timeoutMs}ms.`
              : err instanceof Error
                ? err.message
                : 'Gemini network request failed.',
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
        message: 'Gemini inference failed after retries.',
      })
    );
  }
}
