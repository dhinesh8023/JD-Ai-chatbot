import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ServiceReadiness } from '@jd-ai/shared';
import { env } from './env.js';

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      !value.includes('your-project-ref')
    );
  } catch {
    return false;
  }
}

const hasValidUrl = isValidHttpUrl(env.SUPABASE_URL);
const hasAnonKey =
  Boolean(env.SUPABASE_ANON_KEY) && !env.SUPABASE_ANON_KEY.includes('your-supabase-');
const hasServiceKey =
  Boolean(env.SUPABASE_SERVICE_ROLE_KEY) &&
  !env.SUPABASE_SERVICE_ROLE_KEY.includes('your-supabase-');

export const supabasePublic: SupabaseClient | null =
  hasValidUrl && hasAnonKey
    ? createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

export const supabaseAdmin: SupabaseClient | null =
  hasValidUrl && hasServiceKey
    ? createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

export function getSupabaseStatus(): ServiceReadiness {
  if (!hasValidUrl) {
    return {
      configured: false,
      status: 'unconfigured',
      details: 'SUPABASE_URL is not configured with a live project URL.',
    };
  }

  if (!hasServiceKey && !hasAnonKey) {
    return {
      configured: false,
      status: 'unconfigured',
      details: 'Supabase API keys are not set in backend environment variables.',
    };
  }

  if (!hasServiceKey) {
    return {
      configured: true,
      status: 'degraded',
      details: 'Supabase anon key configured; SUPABASE_SERVICE_ROLE_KEY missing for server writes.',
    };
  }

  return {
    configured: true,
    status: 'ready',
    details: 'Supabase client initialized for PostgreSQL and Auth integration.',
  };
}
