import {
  AIProviderNotConfiguredError,
  AIProviderRegistry,
  AIProviderRequestError,
  GeminiProviderAdapter,
  OpenAIProviderAdapter,
  type AIGenerateResult,
  type AIMessage,
} from '@jd-ai/ai-core';
import type {
  PersonalityMode,
  ServiceReadiness,
  SupportedLanguage,
} from '@jd-ai/shared';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

const registry = new AIProviderRegistry();

registry.register(
  new GeminiProviderAdapter({
    apiKey: env.GEMINI_API_KEY,
    defaultModel: env.AI_PROVIDER === 'gemini' && env.AI_MODEL ? env.AI_MODEL : undefined,
    baseUrl: env.GEMINI_BASE_URL || undefined,
    defaultTimeoutMs: env.AI_TIMEOUT_MS,
    defaultMaxRetries: env.AI_MAX_RETRIES,
  }),
  env.AI_PROVIDER === 'gemini'
);

registry.register(
  new OpenAIProviderAdapter({
    apiKey: env.OPENAI_API_KEY,
    defaultModel: env.AI_PROVIDER === 'openai' && env.AI_MODEL ? env.AI_MODEL : undefined,
    baseUrl: env.OPENAI_BASE_URL || undefined,
    defaultTimeoutMs: env.AI_TIMEOUT_MS,
    defaultMaxRetries: env.AI_MAX_RETRIES,
  }),
  env.AI_PROVIDER === 'openai'
);

const tokenTelemetry = {
  totalRequests: 0,
  successfulRequests: 0,
  failedRequests: 0,
  totalPromptTokens: 0,
  totalCompletionTokens: 0,
  totalTokens: 0,
  lastLatencyMs: null as number | null,
};

export function getTokenTelemetry() {
  return { ...tokenTelemetry };
}

export function getAIStatus(): ServiceReadiness & {
  activeProvider: string | null;
  activeModel: string | null;
  providers: ReturnType<AIProviderRegistry['listStatuses']>;
} {
  const active = registry.getActive();
  const providers = registry.listStatuses();

  if (!active) {
    return {
      configured: false,
      status: 'unconfigured',
      details: 'No AI provider registered.',
      activeProvider: null,
      activeModel: null,
      providers,
    };
  }

  if (!active.isConfigured()) {
    return {
      configured: false,
      status: 'unconfigured',
      details: `Active provider "${active.name}" (${active.defaultModel}) is awaiting an API key in backend .env. RAG retrieval & safeguards are active.`,
      activeProvider: active.name,
      activeModel: active.defaultModel,
      providers,
    };
  }

  return {
    configured: true,
    status: 'ready',
    details: `Provider "${active.name}" (${active.defaultModel}) active with RAG grounding.`,
    activeProvider: active.name,
    activeModel: active.defaultModel,
    providers,
  };
}

export async function runLLMInference(params: {
  messages: AIMessage[];
  mode: PersonalityMode;
  language: SupportedLanguage;
  diagnosticContext?: unknown;
}): Promise<AIGenerateResult> {
  const active = registry.getActive();
  if (!active) {
    throw new AppError('No AI provider registered on server.', 503, 'AI_PROVIDER_MISSING');
  }

  tokenTelemetry.totalRequests += 1;

  try {
    const result = await active.generateText({
      messages: params.messages,
      temperature: env.AI_TEMPERATURE,
      maxTokens: env.AI_MAX_TOKENS,
      timeoutMs: env.AI_TIMEOUT_MS,
      maxRetries: env.AI_MAX_RETRIES,
      mode: params.mode,
      language: params.language,
    });

    tokenTelemetry.successfulRequests += 1;
    tokenTelemetry.lastLatencyMs = result.latencyMs;
    if (result.usage) {
      tokenTelemetry.totalPromptTokens += result.usage.promptTokens ?? 0;
      tokenTelemetry.totalCompletionTokens += result.usage.completionTokens ?? 0;
      tokenTelemetry.totalTokens += result.usage.totalTokens ?? 0;
    }

    return result;
  } catch (err) {
    tokenTelemetry.failedRequests += 1;

    if (err instanceof AIProviderNotConfiguredError) {
      throw new AppError(
        err.message,
        503,
        'AI_NOT_CONFIGURED',
        params.diagnosticContext
      );
    }

    if (err instanceof AIProviderRequestError) {
      throw new AppError(
        err.message,
        err.statusCode,
        err.code,
        params.diagnosticContext
      );
    }

    throw new AppError(
      err instanceof Error ? err.message : 'LLM inference failed.',
      502,
      'AI_INFERENCE_FAILED',
      params.diagnosticContext
    );
  }
}
