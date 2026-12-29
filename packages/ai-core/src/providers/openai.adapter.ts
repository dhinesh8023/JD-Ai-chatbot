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

function linkAbortSignals(
  externalSignal: AbortSignal | undefined,
  timeoutMs: number
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('TIMEOUT')), timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason ?? new Error('ABORTED'));
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason ?? new Error('ABORTED'));
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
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
      if (options.signal?.aborted) {
        throw new AIProviderRequestError({
          providerName: this.name,
          statusCode: 499,
          code: 'REQUEST_ABORTED',
          retryable: false,
          message: 'Generation stopped by user.',
        });
      }

      const { signal, cleanup } = linkAbortSignals(options.signal, timeoutMs);

      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify(payload),
          signal,
        });

        cleanup();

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
        cleanup();
        if (options.signal?.aborted) {
          throw new AIProviderRequestError({
            providerName: this.name,
            statusCode: 499,
            code: 'REQUEST_ABORTED',
            retryable: false,
            message: 'Generation stopped by user.',
          });
        }

        if (err instanceof AIProviderRequestError) {
          if (!err.retryable || attempt === maxRetries) throw err;
          lastError = err;
        } else {
          const isTimeout =
            (signal.aborted && !options.signal?.aborted) ||
            (err instanceof Error &&
              (err.name === 'AbortError' ||
                err.name === 'TimeoutError' ||
                err.message === 'TIMEOUT'));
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

  public async generateTextStream(
    options: AIGenerateOptions,
    onDelta: (chunk: string) => void
  ): Promise<AIGenerateResult> {
    if (!this.isConfigured() || !this.apiKey) {
      throw new AIProviderNotConfiguredError(this.name);
    }

    const model = options.model?.trim() || this.defaultModel;
    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;
    const endpoint = `${this.baseUrl}/chat/completions`;
    const startedAt = Date.now();
    const { signal, cleanup } = linkAbortSignals(options.signal, timeoutMs);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: options.messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          temperature: options.temperature ?? 0.3,
          max_tokens: options.maxTokens ?? 1024,
          stream: true,
          stream_options: { include_usage: true },
        }),
        signal,
      });

      if (!response.ok || !response.body) {
        const errBody = await response.text().catch(() => '');
        throw new AIProviderRequestError({
          providerName: this.name,
          statusCode: response.status,
          code: `OPENAI_HTTP_${response.status}`,
          retryable: isRetryableStatus(response.status),
          message: `OpenAI stream returned ${response.status}: ${errBody.slice(0, 300) || response.statusText}`,
        });
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';
      let resolvedModel = model;
      let usage: AIGenerateResult['usage'];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;

          try {
            const parsed = JSON.parse(jsonStr) as {
              model?: string;
              choices?: Array<{ delta?: { content?: string } }>;
              usage?: {
                prompt_tokens?: number;
                completion_tokens?: number;
                total_tokens?: number;
              };
            };

            if (parsed.model) resolvedModel = parsed.model;
            const piece = parsed.choices?.[0]?.delta?.content ?? '';
            if (piece) {
              fullText += piece;
              onDelta(piece);
            }
            if (parsed.usage) {
              usage = {
                promptTokens: parsed.usage.prompt_tokens,
                completionTokens: parsed.usage.completion_tokens,
                totalTokens: parsed.usage.total_tokens,
              };
            }
          } catch {
            // ignore partial SSE line
          }
        }
      }

      cleanup();

      const trimmed = fullText.trim();
      if (!trimmed) {
        throw new AIProviderRequestError({
          providerName: this.name,
          statusCode: 502,
          code: 'OPENAI_EMPTY_RESPONSE',
          retryable: false,
          message: 'OpenAI stream ended without content.',
        });
      }

      return {
        content: trimmed,
        provider: this.name,
        model: resolvedModel,
        latencyMs: Date.now() - startedAt,
        usage,
      };
    } catch (err) {
      cleanup();
      if (options.signal?.aborted) {
        throw new AIProviderRequestError({
          providerName: this.name,
          statusCode: 499,
          code: 'REQUEST_ABORTED',
          retryable: false,
          message: 'Generation stopped by user.',
        });
      }
      if (err instanceof AIProviderRequestError) throw err;
      throw new AIProviderRequestError({
        providerName: this.name,
        statusCode: 502,
        code: 'OPENAI_STREAM_ERROR',
        retryable: true,
        message: err instanceof Error ? err.message : 'OpenAI streaming failed.',
      });
    }
  }
}
