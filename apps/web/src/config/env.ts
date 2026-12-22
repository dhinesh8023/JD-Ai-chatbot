export const webEnv = {
  appName: import.meta.env.VITE_APP_NAME || 'JD-AI',
  apiUrl: (import.meta.env.VITE_API_URL || '').replace(/\/$/, ''),
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || '',
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
} as const;

export function buildApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return webEnv.apiUrl ? `${webEnv.apiUrl}${normalized}` : normalized;
}
