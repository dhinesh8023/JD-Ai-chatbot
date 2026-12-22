import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { webEnv } from './env';

const isConfigured =
  Boolean(webEnv.supabaseUrl) &&
  Boolean(webEnv.supabaseAnonKey) &&
  !webEnv.supabaseUrl.includes('your-project-ref') &&
  !webEnv.supabaseAnonKey.includes('your-supabase-');

export const supabaseClient: SupabaseClient | null = isConfigured
  ? createClient(webEnv.supabaseUrl, webEnv.supabaseAnonKey)
  : null;

export const isSupabaseClientConfigured = isConfigured;
