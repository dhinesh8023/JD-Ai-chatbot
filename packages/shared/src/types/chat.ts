export type ChatRole = 'user' | 'assistant' | 'system';

export type PersonalityMode = 'auto' | 'personal' | 'professional';

export type SupportedLanguage = 'auto' | 'en' | 'ta' | 'thanglish' | 'hi';

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: ChatRole;
  content: string;
  detectedLanguage?: Exclude<SupportedLanguage, 'auto'>;
  effectiveMode?: Exclude<PersonalityMode, 'auto'>;
  createdAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  personalityMode: PersonalityMode;
  language: SupportedLanguage;
  createdAt: string;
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
  message: ChatMessage;
  detectedLanguage: Exclude<SupportedLanguage, 'auto'>;
  effectiveMode: Exclude<PersonalityMode, 'auto'>;
  sources: Array<{
    title: string;
    sourceType: string;
    similarity?: number;
  }>;
}

export interface ChatStatusResponse {
  ready: boolean;
  phase: string;
  activeProvider: string | null;
  ragEnabled: boolean;
  message: string;
}
