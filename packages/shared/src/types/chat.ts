import type { KnowledgeCategory, VerificationStatus } from './knowledge.js';

export type ChatRole = 'user' | 'assistant' | 'system';

export type PersonalityMode = 'auto' | 'personal' | 'professional';

export type CoreLanguageCode = 'auto' | 'en' | 'ta' | 'thanglish' | 'hi';
export type SupportedLanguage = CoreLanguageCode | (string & {});
export type ConcreteLanguage = Exclude<SupportedLanguage, 'auto'>;

export interface LanguageOption {
  id: SupportedLanguage;
  label: string;
  nativeLabel?: string;
  isBuiltIn: boolean;
  description?: string;
}

export type MessageFeedback = 'up' | 'down';

export type QuestionIntent =
  | 'identity_intro'
  | 'technical_skills'
  | 'projects'
  | 'experience_internships'
  | 'academic_cgpa'
  | 'career_goals'
  | 'achievements_certs'
  | 'hobbies_interests'
  | 'contact_links'
  | 'follow_up'
  | 'general_greeting'
  | 'general_query';

export interface SourceAttribution {
  id: string;
  title: string;
  sourceType: 'knowledge_item' | 'document';
  category: KnowledgeCategory;
  excerpt: string;
  relevance: number;
  verificationStatus: VerificationStatus;
  knowledgeItemId: string | null;
  documentId: string | null;
  disclaimer: string;
}

export interface RagDiagnostics {
  detectedLanguage: ConcreteLanguage;
  languageSource?: 'manual' | 'detected' | 'preserved_followup';
  isMixedLanguage?: boolean;
  intent: QuestionIntent;
  activeTopic?: string | null;
  topicShifted?: boolean;
  resolvedQuery?: string;
  targetCategories: KnowledgeCategory[];
  retrievedCount: number;
  blockedSummary: {
    unverifiedBlocked: number;
    outdatedBlocked: number;
    missingBlocked: number;
    privateBlocked: number;
  };
  conflictDetected: boolean;
  conflictSummary?: string;
  groundingStatus: 'grounded' | 'unavailable' | 'greeting' | 'conflict_detected';
  sources: SourceAttribution[];
}

export interface TokenUsageStats {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: ChatRole;
  content: string;
  detectedLanguage?: ConcreteLanguage;
  effectiveMode?: Exclude<PersonalityMode, 'auto'>;
  intent?: QuestionIntent;
  sources?: SourceAttribution[];
  ragDiagnostics?: RagDiagnostics;
  followUpSuggestions?: string[];
  feedback?: MessageFeedback | null;
  regeneratedFromId?: string | null;
  usage?: TokenUsageStats;
  model?: string;
  provider?: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  personalityMode: PersonalityMode;
  language: SupportedLanguage;
  lastDetectedLanguage?: ConcreteLanguage | null;
  summary?: string | null;
  activeTopic?: string | null;
  visitorSessionId?: string | null;
  memoryEnabled?: boolean;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDetail {
  conversation: Conversation;
  messages: ChatMessage[];
}

export interface VisitorMemoryProfile {
  sessionId: string;
  preferredMode: PersonalityMode;
  preferredLanguage: SupportedLanguage;
  allowLongTermMemory: boolean;
  rememberedTopics: string[];
  notes: string[];
  updatedAt: string;
}

export interface ChatRequest {
  message: string;
  conversationId?: string;
  sessionId?: string;
  mode?: PersonalityMode;
  language?: SupportedLanguage;
}

export interface ChatResponse {
  conversationId: string;
  conversation: Conversation;
  message: ChatMessage;
  detectedLanguage: ConcreteLanguage;
  effectiveMode: Exclude<PersonalityMode, 'auto'>;
  intent: QuestionIntent;
  sources: SourceAttribution[];
  followUpSuggestions: string[];
  ragDiagnostics: RagDiagnostics;
  usage?: TokenUsageStats;
}

export type ChatStreamEvent =
  | {
      type: 'meta';
      conversationId: string;
      detectedLanguage: ConcreteLanguage;
      effectiveMode: Exclude<PersonalityMode, 'auto'>;
      intent: QuestionIntent;
      sources: SourceAttribution[];
      ragDiagnostics: RagDiagnostics;
    }
  | {
      type: 'delta';
      text: string;
    }
  | {
      type: 'done';
      response: ChatResponse;
    }
  | {
      type: 'error';
      code: string;
      statusCode: number;
      message: string;
      details?: unknown;
    };

export interface ChatStatusResponse {
  ready: boolean;
  phase: string;
  activeProvider: string | null;
  activeModel: string | null;
  ragEnabled: boolean;
  streamingSupported: boolean;
  storageBackend: 'supabase-pgvector' | 'local-fallback';
  embeddingProvider: string;
  supportedLanguages?: LanguageOption[];
  tokenTelemetry: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    totalPromptTokens: number;
    totalCompletionTokens: number;
    totalTokens: number;
    lastLatencyMs: number | null;
  };
  message: string;
}
