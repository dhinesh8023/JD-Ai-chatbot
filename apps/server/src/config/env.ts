import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseExtraLanguagesEnv } from '@jd-ai/ai-core';
import { BUILTIN_LANGUAGES, type LanguageOption } from '@jd-ai/shared';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../../.env');
const serverEnvPath = path.resolve(__dirname, '../../.env');

dotenv.config({ path: rootEnvPath });
dotenv.config({ path: serverEnvPath, override: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),

  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  SUPABASE_STORAGE_BUCKET: z.string().default('knowledge-documents'),

  AI_PROVIDER: z.enum(['gemini', 'openai']).default('gemini'),
  AI_MODEL: z.string().optional().default(''),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  AI_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  AI_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.3),
  AI_MAX_TOKENS: z.coerce.number().int().min(64).max(8192).default(1024),
  EMBEDDING_PROVIDER: z.enum(['gemini', 'openai', 'local']).default('gemini'),
  EMBEDDING_MODEL: z.string().optional().default(''),
  RAG_SIMILARITY_THRESHOLD: z.coerce.number().min(-1).max(1).default(0.22),
  RAG_TOP_K: z.coerce.number().int().min(1).max(20).default(8),
  EXTRA_LANGUAGES: z.string().optional().default('te:Telugu,ml:Malayalam,kn:Kannada'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_BASE_URL: z.string().optional().default(''),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_BASE_URL: z.string().optional().default(''),

  STT_PROVIDER: z.enum(['web-speech', 'openai', 'groq']).default('web-speech'),
  STT_MODEL: z.string().optional().default('whisper-1'),
  STT_BASE_URL: z.string().optional().default('https://api.openai.com/v1'),
  STT_API_KEY: z.string().optional().default(''),

  TTS_PROVIDER: z.enum(['web-speech', 'openai', 'elevenlabs']).default('web-speech'),
  TTS_MODEL: z.string().optional().default('gpt-4o-mini-tts'),
  TTS_VOICE_ID: z.string().optional().default('alloy'),
  TTS_BASE_URL: z.string().optional().default('https://api.openai.com/v1'),
  TTS_API_KEY: z.string().optional().default(''),

  AVATAR_DEFAULT_MODE: z.enum(['3d', 'photo']).default('3d'),
  AVATAR_3D_MODEL_URL: z
    .string()
    .optional()
    .default('/assets/avatars/Business_Male_06.low.glb'),
  AVATAR_3D_MOBILE_URL: z
    .string()
    .optional()
    .default('/assets/avatars/Business_Male_06.low.glb'),
  AVATAR_ANIMATIONS_URL: z
    .string()
    .optional()
    .default('/assets/avatars/rocketbox-anims-male.glb'),
  AVATAR_REAL_PHOTO_URL: z.string().optional().default(''),

  ADMIN_EMAIL: z.string().email().default('admin@jd-ai.local'),
  ADMIN_PASSWORD: z.string().optional().default(''),
  ADMIN_PASSWORD_HASH: z.string().optional().default(''),
  ADMIN_SESSION_SECRET: z.string().optional().default(''),
  ADMIN_SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),

  WIDGET_ALLOWED_ORIGINS: z
    .string()
    .default(
      'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5175,http://127.0.0.1:5175,http://localhost:5176,http://127.0.0.1:5176,http://localhost:5177,http://127.0.0.1:5177'
    ),
  WIDGET_PUBLIC_KEYS: z
    .string()
    .default('jd-portfolio-public,jayavel-events-public,jd-sample-public,jd-widget-demo'),
  WIDGET_RATE_LIMIT_MAX: z.coerce.number().int().min(5).max(500).default(40),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid server environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;
const extraLanguages = parseExtraLanguagesEnv(raw.EXTRA_LANGUAGES);

export const env = {
  ...raw,
  extraLanguages,
  supportedLanguages: [...BUILTIN_LANGUAGES, ...extraLanguages] as LanguageOption[],
  corsOrigins: raw.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  widgetAllowedOrigins: raw.WIDGET_ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  widgetPublicKeys: raw.WIDGET_PUBLIC_KEYS.split(',')
    .map((k) => k.trim())
    .filter(Boolean),
};
