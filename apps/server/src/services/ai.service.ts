import {
  AIProviderNotConfiguredError,
  AIProviderRegistry,
  GeminiProviderAdapter,
  OpenAIProviderAdapter,
  buildJDAISystemPrompt,
} from '@jd-ai/ai-core';
import type { PersonalityMode, ServiceReadiness, SupportedLanguage } from '@jd-ai/shared';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

const registry = new AIProviderRegistry();

registry.register(
  new GeminiProviderAdapter({
    apiKey: env.GEMINI_API_KEY,
    defaultModel: env.AI_PROVIDER === 'gemini' && env.AI_MODEL ? env.AI_MODEL : undefined,
  }),
  env.AI_PROVIDER === 'gemini'
);

registry.register(
  new OpenAIProviderAdapter({
    apiKey: env.OPENAI_API_KEY,
    defaultModel: env.AI_PROVIDER === 'openai' && env.AI_MODEL ? env.AI_MODEL : undefined,
  }),
  env.AI_PROVIDER === 'openai'
);

export function getAIStatus(): ServiceReadiness & {
  activeProvider: string | null;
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
      providers,
    };
  }

  if (!active.isConfigured()) {
    return {
      configured: false,
      status: 'unconfigured',
      details: `Active provider "${active.name}" is awaiting API key configuration (live inference activates in Phase 3).`,
      activeProvider: active.name,
      providers,
    };
  }

  return {
    configured: true,
    status: 'ready',
    details: `Provider "${active.name}" (${active.defaultModel}) configured; RAG pipeline activates in Phase 3.`,
    activeProvider: active.name,
    providers,
  };
}

export async function generateChatResponse(params: {
  message: string;
  mode: PersonalityMode;
  language: SupportedLanguage;
}) {
  const active = registry.getActive();
  if (!active) {
    throw new AppError('No AI provider registered on server.', 503, 'AI_PROVIDER_MISSING');
  }

  const systemPrompt = buildJDAISystemPrompt({
    mode: params.mode,
    language: params.language,
    contextChunks: [],
  });

  try {
    return await active.generateText({
      mode: params.mode,
      language: params.language,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: params.message },
      ],
    });
  } catch (err) {
    if (err instanceof AIProviderNotConfiguredError) {
      throw new AppError(err.message, 503, 'AI_NOT_CONFIGURED');
    }
    throw new AppError(
      err instanceof Error ? err.message : 'AI generation failed.',
      501,
      'AI_PIPELINE_PENDING'
    );
  }
}
