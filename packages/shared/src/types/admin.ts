import type { AvatarDisplayMode } from './avatar.js';
import type {
  ChatMessage,
  Conversation,
  PersonalityMode,
  RagDiagnostics,
  SupportedLanguage,
  TokenUsageStats,
} from './chat.js';
import type { KnowledgeCategory } from './knowledge.js';
import type { VoiceSttProvider, VoiceTtsProvider } from './voice.js';

export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  role: 'admin';
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminSessionInfo {
  id: string;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
  expiresAt: string;
  lastActiveAt: string;
  current: boolean;
}

export interface AdminAuditEntry {
  id: string;
  adminEmail: string;
  action: string;
  resource: string;
  ipAddress: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminAuthLoginRequest {
  email: string;
  password: string;
}

export interface AdminAuthResponse {
  authenticated: boolean;
  admin: AdminUser;
  sessionToken?: string;
  expiresAt: string;
  authBackend: 'supabase' | 'local-fallback';
  usingDefaultDevPassword?: boolean;
}

export interface AdminOverviewStats {
  totalConversations: number;
  totalMessages: number;
  userMessages: number;
  assistantMessages: number;
  positiveFeedback: number;
  negativeFeedback: number;
  totalKnowledgeEntries: number;
  verifiedKnowledgeEntries: number;
  publicKnowledgeEntries: number;
  totalUploadedDocuments: number;
  indexedDocuments: number;
  failedDocuments: number;
  processingDocuments: number;
  totalChunks: number;
  aiUsage: TokenUsageStats & {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    lastLatencyMs: number | null;
  };
  recentConversations: Array<
    Conversation & {
      messageCount: number;
      lastMessagePreview: string | null;
    }
  >;
  storageBackend: 'supabase' | 'local-fallback';
  knowledgeBackend: 'supabase-pgvector' | 'local-fallback';
  authBackend: 'supabase' | 'local-fallback';
}

export interface AdminSystemConfig {
  ai: {
    provider: 'gemini' | 'openai';
    model: string;
    systemPromptOverride: string;
    temperature: number;
    maxTokens: number;
    timeoutMs: number;
    maxRetries: number;
    geminiKeyConfigured: boolean;
    openaiKeyConfigured: boolean;
  };
  rag: {
    similarityThreshold: number;
    topK: number;
    strictGrounding: boolean;
  };
  personality: {
    defaultMode: PersonalityMode;
    enabledModes: PersonalityMode[];
    customPersonaNotes: string;
  };
  language: {
    defaultLanguage: SupportedLanguage;
    autoDetect: boolean;
    preserveFollowUpLanguage: boolean;
    extraLanguages: string;
  };
  voice: {
    sttProvider: VoiceSttProvider;
    sttModel: string;
    ttsProvider: VoiceTtsProvider;
    ttsModel: string;
    ttsVoiceId: string;
    defaultSpeechLocale: string;
    autoSpeakDefault: boolean;
    sttKeyConfigured: boolean;
    ttsKeyConfigured: boolean;
  };
  website: {
    brandName: string;
    ownerName: string;
    welcomeTitle: string;
    welcomeSubtitle: string;
    publicChatEnabled: boolean;
  };
  avatar?: {
    defaultMode: AvatarDisplayMode;
    model3dUrl: string;
    model3dMobileUrl: string;
    animationsUrl: string;
    realPhotoUrl: string;
    avatarName: string;
    licenseNotice: string;
  };
  security: {
    sessionTtlHours: number;
    rateLimitMax: number;
    publicAdminRegistration: false;
    requireStrictOriginCheck: boolean;
  };
  updatedAt: string;
}

export type AdminSystemConfigUpdate = Partial<{
  ai: Partial<
    Pick<
      AdminSystemConfig['ai'],
      'provider' | 'model' | 'systemPromptOverride' | 'temperature' | 'maxTokens' | 'timeoutMs' | 'maxRetries'
    >
  >;
  rag: Partial<AdminSystemConfig['rag']>;
  personality: Partial<AdminSystemConfig['personality']>;
  language: Partial<AdminSystemConfig['language']>;
  voice: Partial<
    Pick<
      AdminSystemConfig['voice'],
      | 'sttProvider'
      | 'sttModel'
      | 'ttsProvider'
      | 'ttsModel'
      | 'ttsVoiceId'
      | 'defaultSpeechLocale'
      | 'autoSpeakDefault'
    >
  >;
  website: Partial<AdminSystemConfig['website']>;
  avatar: Partial<NonNullable<AdminSystemConfig['avatar']>>;
  security: Partial<
    Pick<
      AdminSystemConfig['security'],
      'sessionTtlHours' | 'rateLimitMax' | 'requireStrictOriginCheck'
    >
  >;
}>;

export interface AdminAnalyticsData {
  totalSessions: number;
  longTermMemoryOptInCount: number;
  languageBreakdown: Array<{ language: string; count: number }>;
  modeBreakdown: Array<{ mode: string; count: number }>;
  intentBreakdown: Array<{ intent: string; count: number }>;
  knowledgeCategoryBreakdown: Array<{
    category: KnowledgeCategory;
    items: number;
    verified: number;
    publicCount: number;
  }>;
  feedbackSummary: {
    up: number;
    down: number;
    unrated: number;
  };
  dailyActivity: Array<{
    date: string;
    userMessages: number;
    assistantMessages: number;
  }>;
}

export interface AdminConversationListItem extends Conversation {
  messageCount: number;
  lastMessagePreview: string | null;
}

export interface AdminPlaygroundRequest {
  question: string;
  mode?: PersonalityMode;
  language?: SupportedLanguage;
  compareModes?: boolean;
  includeUnverifiedPreview?: boolean;
  customSystemPromptOverride?: string;
}

export interface AdminPlaygroundModeRun {
  mode: Exclude<PersonalityMode, 'auto'>;
  answer: string | null;
  provider: string | null;
  model: string | null;
  usage: ChatMessage['usage'] | null;
  aiError: string | null;
  systemPromptPreview: string;
}

export interface AdminPlaygroundResponse {
  question: string;
  requestedMode: PersonalityMode;
  effectiveMode: Exclude<PersonalityMode, 'auto'>;
  requestedLanguage: SupportedLanguage;
  detectedLanguage: string;
  ragDiagnostics: RagDiagnostics;
  systemPromptPreview: string;
  unverifiedCandidatesCount: number;
  answer: string | null;
  provider: string | null;
  model: string | null;
  usage: ChatMessage['usage'] | null;
  aiError: string | null;
  modeComparisons?: AdminPlaygroundModeRun[];
}
