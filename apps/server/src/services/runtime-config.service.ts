import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  AdminSystemConfig,
  AdminSystemConfigUpdate,
} from '@jd-ai/shared';
import { parseExtraLanguagesEnv } from '@jd-ai/ai-core';
import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_CONFIG_PATH = path.resolve(__dirname, '../../.local-data/runtime-config.json');
const SETTINGS_KEY = 'admin_runtime_config';

function defaultRuntimeConfig(): AdminSystemConfig {
  return {
    ai: {
      provider: env.AI_PROVIDER,
      model:
        env.AI_MODEL ||
        (env.AI_PROVIDER === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash'),
      systemPromptOverride: '',
      temperature: env.AI_TEMPERATURE,
      maxTokens: env.AI_MAX_TOKENS,
      timeoutMs: env.AI_TIMEOUT_MS,
      maxRetries: env.AI_MAX_RETRIES,
      geminiKeyConfigured: Boolean(env.GEMINI_API_KEY.trim()),
      openaiKeyConfigured: Boolean(env.OPENAI_API_KEY.trim()),
    },
    rag: {
      similarityThreshold: env.RAG_SIMILARITY_THRESHOLD,
      topK: env.RAG_TOP_K,
      strictGrounding: true,
    },
    personality: {
      defaultMode: 'auto',
      enabledModes: ['auto', 'personal', 'professional'],
      customPersonaNotes: '',
    },
    language: {
      defaultLanguage: 'auto',
      autoDetect: true,
      preserveFollowUpLanguage: true,
      extraLanguages: env.EXTRA_LANGUAGES,
    },
    voice: {
      sttProvider: env.STT_PROVIDER,
      sttModel: env.STT_MODEL,
      ttsProvider: env.TTS_PROVIDER,
      ttsModel: env.TTS_MODEL,
      ttsVoiceId: env.TTS_VOICE_ID,
      defaultSpeechLocale: 'en-IN',
      autoSpeakDefault: false,
      sttKeyConfigured: Boolean(env.STT_API_KEY.trim() || env.OPENAI_API_KEY.trim()),
      ttsKeyConfigured: Boolean(env.TTS_API_KEY.trim() || env.OPENAI_API_KEY.trim()),
    },
    website: {
      brandName: 'JD-AI',
      ownerName: 'Dhinesh Jayavel',
      welcomeTitle: "Hey! I'm JD-AI, the digital twin of Dhinesh Jayavel.",
      welcomeSubtitle:
        'Ask me anything about my skills, projects, education, experience, or interests.',
      publicChatEnabled: true,
    },
    avatar: {
      defaultMode: env.AVATAR_DEFAULT_MODE,
      model3dUrl: env.AVATAR_3D_MODEL_URL,
      model3dMobileUrl: env.AVATAR_3D_MOBILE_URL,
      animationsUrl: env.AVATAR_ANIMATIONS_URL,
      realPhotoUrl: env.AVATAR_REAL_PHOTO_URL,
      avatarName: 'Dhinesh Jayavel — 3D Digital Human',
      licenseNotice:
        'Microsoft Rocketbox rigged avatar & animations (MIT License, Copyright 2020 Microsoft)',
    },
    security: {
      sessionTtlHours: env.ADMIN_SESSION_TTL_HOURS,
      rateLimitMax: env.RATE_LIMIT_MAX,
      publicAdminRegistration: false,
      requireStrictOriginCheck: true,
    },
    updatedAt: new Date().toISOString(),
  };
}

let cachedConfig: AdminSystemConfig | null = null;
let loadedFromStorage = false;

function withSecretFlags(cfg: AdminSystemConfig): AdminSystemConfig {
  return {
    ...cfg,
    ai: {
      ...cfg.ai,
      geminiKeyConfigured: Boolean(env.GEMINI_API_KEY.trim()),
      openaiKeyConfigured: Boolean(env.OPENAI_API_KEY.trim()),
    },
    voice: {
      ...cfg.voice,
      sttKeyConfigured: Boolean(env.STT_API_KEY.trim() || env.OPENAI_API_KEY.trim()),
      ttsKeyConfigured: Boolean(env.TTS_API_KEY.trim() || env.OPENAI_API_KEY.trim()),
    },
    security: {
      ...cfg.security,
      publicAdminRegistration: false,
    },
  };
}

function mergeConfig(
  base: AdminSystemConfig,
  patch: AdminSystemConfigUpdate
): AdminSystemConfig {
  const defaultAvatar = defaultRuntimeConfig().avatar!;
  return {
    ai: { ...base.ai, ...(patch.ai ?? {}) },
    rag: { ...base.rag, ...(patch.rag ?? {}) },
    personality: { ...base.personality, ...(patch.personality ?? {}) },
    language: { ...base.language, ...(patch.language ?? {}) },
    voice: { ...base.voice, ...(patch.voice ?? {}) },
    website: { ...base.website, ...(patch.website ?? {}) },
    avatar: {
      ...defaultAvatar,
      ...(base.avatar ?? {}),
      ...(patch.avatar ?? {}),
    },
    security: {
      ...base.security,
      ...(patch.security ?? {}),
      publicAdminRegistration: false,
    },
    updatedAt: new Date().toISOString(),
  };
}

export function getRuntimeConfigSync(): AdminSystemConfig {
  if (!cachedConfig) {
    cachedConfig = defaultRuntimeConfig();
  }
  return withSecretFlags(cachedConfig);
}

export async function getRuntimeConfig(): Promise<AdminSystemConfig> {
  if (loadedFromStorage && cachedConfig) {
    return withSecretFlags(cachedConfig);
  }

  const fallback = defaultRuntimeConfig();
  let stored: AdminSystemConfigUpdate | null = null;

  if (supabaseAdmin) {
    try {
      const { data } = await supabaseAdmin
        .from('system_settings')
        .select('value')
        .eq('key', SETTINGS_KEY)
        .maybeSingle();
      if (data?.value && typeof data.value === 'object') {
        stored = data.value as AdminSystemConfigUpdate;
      }
    } catch {
      // fallback to local file
    }
  }

  if (!stored) {
    try {
      const raw = await fs.readFile(LOCAL_CONFIG_PATH, 'utf8');
      stored = JSON.parse(raw) as AdminSystemConfigUpdate;
    } catch {
      stored = null;
    }
  }

  cachedConfig = stored ? mergeConfig(fallback, stored) : fallback;
  loadedFromStorage = true;
  return withSecretFlags(cachedConfig);
}

export async function updateRuntimeConfig(
  patch: AdminSystemConfigUpdate
): Promise<AdminSystemConfig> {
  const current = await getRuntimeConfig();
  const next = withSecretFlags(mergeConfig(current, patch));

  // Keep env runtime values synchronized where read directly by shared helpers
  env.AI_PROVIDER = next.ai.provider;
  env.AI_MODEL = next.ai.model;
  env.AI_TEMPERATURE = next.ai.temperature;
  env.AI_MAX_TOKENS = next.ai.maxTokens;
  env.AI_TIMEOUT_MS = next.ai.timeoutMs;
  env.AI_MAX_RETRIES = next.ai.maxRetries;
  env.RAG_SIMILARITY_THRESHOLD = next.rag.similarityThreshold;
  env.RAG_TOP_K = next.rag.topK;
  env.EXTRA_LANGUAGES = next.language.extraLanguages;
  env.extraLanguages = parseExtraLanguagesEnv(next.language.extraLanguages);
  env.STT_PROVIDER = next.voice.sttProvider;
  env.STT_MODEL = next.voice.sttModel;
  env.TTS_PROVIDER = next.voice.ttsProvider;
  env.TTS_MODEL = next.voice.ttsModel;
  env.TTS_VOICE_ID = next.voice.ttsVoiceId;

  cachedConfig = next;
  loadedFromStorage = true;

  // Never persist key-configured derived booleans as authoritative secrets
  await fs.mkdir(path.dirname(LOCAL_CONFIG_PATH), { recursive: true });
  await fs.writeFile(LOCAL_CONFIG_PATH, JSON.stringify(next, null, 2), 'utf8');

  if (supabaseAdmin) {
    try {
      await supabaseAdmin.from('system_settings').upsert(
        {
          key: SETTINGS_KEY,
          value: next,
          description: 'JD-AI Phase 7 Runtime AI, RAG, Voice, Language & Security Configuration',
          is_public: false,
        },
        { onConflict: 'key' }
      );
    } catch {
      // local config already persisted
    }
  }

  return next;
}
