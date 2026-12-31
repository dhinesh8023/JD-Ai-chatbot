import {
  AIProviderNotConfiguredError,
  AIProviderRequestError,
  type AIGenerateOptions,
  type AIGenerateResult,
  type AIProvider,
  type AIProviderStatus,
} from '../interfaces/provider.js';

export const SUPPORTED_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
] as const;

export function isSupportedGeminiModel(model: string): boolean {
  const normalized = model.trim().toLowerCase();
  if (!normalized) return false;
  return (
    SUPPORTED_GEMINI_MODELS.includes(
      normalized as (typeof SUPPORTED_GEMINI_MODELS)[number]
    ) || /^gemini-[23](\.[05])?-(flash|flash-lite|pro)(-[a-z0-9.-]+)?$/.test(normalized)
  );
}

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

export class GeminiProviderAdapter implements AIProvider {
  public readonly name = 'gemini';
  public readonly defaultModel: string;
  private readonly apiKey?: string;
  private readonly baseUrl: string;
  private readonly defaultTimeoutMs: number;
  private readonly defaultMaxRetries: number;

  constructor(config: GeminiAdapterConfig = {}) {
    this.apiKey = config.apiKey?.trim() || undefined;
    this.defaultModel = config.defaultModel?.trim() || 'gemini-3.5-flash-lite';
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

  private buildPayload(options: AIGenerateOptions) {
    const systemParts = options.messages
      .filter((m) => m.role === 'system')
      .map((m) => ({ text: m.content }));

    const contents = options.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    return {
      ...(systemParts.length > 0 ? { systemInstruction: { parts: systemParts } } : {}),
      contents,
      generationConfig: {
        temperature: options.temperature ?? 0.3,
        maxOutputTokens: options.maxTokens ?? 1024,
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

    const endpoint = `${this.baseUrl}/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
    const payload = this.buildPayload(options);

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
          headers: { 'Content-Type': 'application/json' },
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
          promptFeedback?: { blockReason?: string };
          candidates?: Array<{
            finishReason?: string;
            content?: { parts?: Array<{ text?: string }> };
          }>;
          usageMetadata?: {
            promptTokenCount?: number;
            candidatesTokenCount?: number;
            totalTokenCount?: number;
          };
        };

        const blockReason = data.promptFeedback?.blockReason;
        const finishReason = data.candidates?.[0]?.finishReason;
        const text =
          data.candidates?.[0]?.content?.parts
            ?.map((p) => p.text ?? '')
            .join('')
            .trim() ?? '';

        if (!text && (blockReason || (finishReason && finishReason !== 'STOP' && finishReason !== 'MAX_TOKENS'))) {
          throw new AIProviderRequestError({
            providerName: this.name,
            statusCode: 422,
            code: 'GEMINI_SAFETY_BLOCKED',
            retryable: false,
            message: `Gemini blocked response validation (${blockReason || finishReason}). Please rephrase your query.`,
          });
        }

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

  public async generateTextStream(
    options: AIGenerateOptions,
    onDelta: (chunk: string) => void
  ): Promise<AIGenerateResult> {
    if (!this.isConfigured() || !this.apiKey) {
      throw new AIProviderNotConfiguredError(this.name);
    }

    const model = options.model?.trim() || this.defaultModel;
    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;
    const endpoint = `${this.baseUrl}/models/${encodeURIComponent(
      model
    )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(this.apiKey)}`;
    const payload = this.buildPayload(options);
    const startedAt = Date.now();
    const { signal, cleanup } = linkAbortSignals(options.signal, timeoutMs);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });

      if (!response.ok || !response.body) {
        const errBody = await response.text().catch(() => '');
        throw new AIProviderRequestError({
          providerName: this.name,
          statusCode: response.status,
          code: `GEMINI_HTTP_${response.status}`,
          retryable: isRetryableStatus(response.status),
          message: `Gemini stream returned ${response.status}: ${errBody.slice(0, 300) || response.statusText}`,
        });
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';
      let lastFinishReason = '';
      let blockReason = '';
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
              promptFeedback?: { blockReason?: string };
              candidates?: Array<{
                finishReason?: string;
                content?: { parts?: Array<{ text?: string }> };
              }>;
              usageMetadata?: {
                promptTokenCount?: number;
                candidatesTokenCount?: number;
                totalTokenCount?: number;
              };
            };

            if (parsed.promptFeedback?.blockReason) {
              blockReason = parsed.promptFeedback.blockReason;
            }
            if (parsed.candidates?.[0]?.finishReason) {
              lastFinishReason = parsed.candidates[0].finishReason;
            }

            const piece =
              parsed.candidates?.[0]?.content?.parts
                ?.map((p) => p.text ?? '')
                .join('') ?? '';

            if (piece) {
              fullText += piece;
              onDelta(piece);
            }
            if (parsed.usageMetadata) {
              usage = {
                promptTokens: parsed.usageMetadata.promptTokenCount,
                completionTokens: parsed.usageMetadata.candidatesTokenCount,
                totalTokens: parsed.usageMetadata.totalTokenCount,
              };
            }
          } catch {
            // ignore partial SSE chunks
          }
        }
      }

      cleanup();

      const trimmed = fullText.trim();
      if (!trimmed && (blockReason || (lastFinishReason && lastFinishReason !== 'STOP' && lastFinishReason !== 'MAX_TOKENS'))) {
        throw new AIProviderRequestError({
          providerName: this.name,
          statusCode: 422,
          code: 'GEMINI_SAFETY_BLOCKED',
          retryable: false,
          message: `Gemini blocked streamed response (${blockReason || lastFinishReason}). Please rephrase your query.`,
        });
      }
      if (!trimmed) {
        throw new AIProviderRequestError({
          providerName: this.name,
          statusCode: 502,
          code: 'GEMINI_EMPTY_RESPONSE',
          retryable: false,
          message: 'Gemini stream ended without content.',
        });
      }

      return {
        content: trimmed,
        provider: this.name,
        model,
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
        code: 'GEMINI_STREAM_ERROR',
        retryable: true,
        message: err instanceof Error ? err.message : 'Gemini streaming failed.',
      });
    }
  }
}
