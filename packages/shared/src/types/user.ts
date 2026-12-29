import type { AvatarDisplayMode } from './avatar.js';
import type { PersonalityMode, SupportedLanguage } from './chat.js';

export interface UserProfile {
  id: string;
  fullName: string;
  displayName: string;
  headline: string | null;
  bio: string | null;
  avatarUrl: string | null;
  role: 'owner' | 'admin' | 'visitor';
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  userId: string;
  defaultPersonalityMode: PersonalityMode;
  preferredLanguage: SupportedLanguage;
  avatarMode: AvatarDisplayMode;
  voiceEnabled: boolean;
  theme: 'dark';
}

export interface ServiceReadiness {
  configured: boolean;
  status: 'ready' | 'unconfigured' | 'degraded' | 'error';
  details: string;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  phase: string;
  timestamp: string;
  uptimeSeconds: number;
  dependencies: {
    supabase: ServiceReadiness;
    ai: ServiceReadiness;
  };
  monitoring?: {
    totalRequests: number;
    serverErrors5xx: number;
    avgLatencyMs: number;
    embeddingCacheHits: number;
    embeddingCacheMisses: number;
    embeddingCacheSize: number;
    blockedAbuseRequests: number;
  };
}

export interface DashboardOverview {
  systemStatus: 'ok' | 'degraded';
  phase: string;
  activeModules: Array<{
    id: string;
    name: string;
    status: 'active' | 'foundation' | 'planned';
    phaseTarget: string;
    description: string;
  }>;
  supabase: ServiceReadiness;
  ai: ServiceReadiness;
  avatar: {
    modesSupported: AvatarDisplayMode[];
    animationStates: string[];
  };
}
