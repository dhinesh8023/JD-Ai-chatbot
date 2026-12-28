import type { KnowledgeCategory, VerificationStatus } from './knowledge.js';

export type ChatRole = 'user' | 'assistant' | 'system';

export type PersonalityMode = 'auto' | 'personal' | 'professional';

export type SupportedLanguage = 'auto' | 'en' | 'ta' | 'thanglish' | 'hi';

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
  detectedLanguage: Exclude<SupportedLanguage, 'auto'>;
  intent: QuestionIntent;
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
  detectedLanguage?: Exclude<SupportedLanguage, 'auto'>;
  effectiveMode?: Exclude<PersonalityMode, 'auto'>;
  intent?: QuestionIntent;
  sources?: SourceAttribution[];
  ragDiagnostics?: RagDiagnostics;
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
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDetail {
  conversation: Conversation;
  messages: ChatMessage[];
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
  message: ChatMessage;
  detectedLanguage: Exclude<SupportedLanguage, 'auto'>;
  effectiveMode: Exclude<PersonalityMode, 'auto'>;
  intent: QuestionIntent;
  sources: SourceAttribution[];
  ragDiagnostics: RagDiagnostics;
  usage?: TokenUsageStats;
}

export interface ChatStatusResponse {
  ready: boolean;
  phase: string;
  activeProvider: string | null;
  activeModel: string | null;
  ragEnabled: boolean;
  storageBackend: 'supabase-pgvector' | 'local-fallback';
  embeddingProvider: string;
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
