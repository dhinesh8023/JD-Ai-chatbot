import { webEnv } from './env';

const isConfigured =
  Boolean(webEnv.supabaseUrl) &&
  Boolean(webEnv.supabaseAnonKey) &&
  !webEnv.supabaseUrl.includes('your-project-ref') &&
  !webEnv.supabaseAnonKey.includes('your-supabase-');

export const supabaseClient = null;

export const isSupabaseClientConfigured = isConfigured;
