import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ChatMessage,
  Conversation,
  ConversationDetail,
  MessageFeedback,
  PersonalityMode,
  SupportedLanguage,
  VisitorMemoryProfile,
} from '@jd-ai/shared';
import { supabaseAdmin } from '../config/supabase.js';

export interface ConversationStore {
  readonly backendName: 'supabase' | 'local-fallback';
  listConversations(params?: {
    q?: string;
    sessionId?: string;
    limit?: number;
  }): Promise<Conversation[]>;
  getConversation(
    id: string,
    sessionId?: string,
    allowAdminBypass?: boolean
  ): Promise<ConversationDetail | null>;
  ensureConversation(params: {
    conversationId?: string;
    sessionId?: string;
    title: string;
    mode: PersonalityMode;
    language: SupportedLanguage;
    memoryEnabled?: boolean;
  }): Promise<Conversation>;
  renameConversation(
    id: string,
    title: string,
    sessionId?: string
  ): Promise<Conversation | null>;
  updateConversationMeta(
    id: string,
    patch: Partial<{
      title: string;
      summary: string | null;
      activeTopic: string | null;
      lastDetectedLanguage: Conversation['lastDetectedLanguage'];
      personalityMode: PersonalityMode;
      language: SupportedLanguage;
      memoryEnabled: boolean;
    }>,
    sessionId?: string
  ): Promise<Conversation | null>;
  clearConversation(id: string, sessionId?: string): Promise<Conversation | null>;
  appendMessage(msg: ChatMessage): Promise<ChatMessage>;
  setMessageFeedback(
    conversationId: string,
    messageId: string,
    feedback: MessageFeedback | null,
    sessionId?: string
  ): Promise<ChatMessage | null>;
  deleteConversation(id: string, sessionId?: string): Promise<boolean>;
  getVisitorMemory(sessionId: string): Promise<VisitorMemoryProfile>;
  updateVisitorMemory(
    sessionId: string,
    patch: Partial<
      Pick<
        VisitorMemoryProfile,
        'preferredMode' | 'preferredLanguage' | 'allowLongTermMemory' | 'rememberedTopics' | 'notes'
      >
    >
  ): Promise<VisitorMemoryProfile>;
  clearVisitorMemory(sessionId: string): Promise<VisitorMemoryProfile>;
  getAdminSnapshot(): Promise<{
    conversations: Conversation[];
    messages: ChatMessage[];
    visitorMemories: VisitorMemoryProfile[];
  }>;
}

interface LocalConversationDb {
  conversations: Conversation[];
  messages: ChatMessage[];
  visitorMemories: VisitorMemoryProfile[];
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_DATA_DIR = path.resolve(__dirname, '../../.local-data');
const LOCAL_CONV_PATH = path.join(LOCAL_DATA_DIR, 'conversations-db.json');

function defaultVisitorMemory(sessionId: string): VisitorMemoryProfile {
  return {
    sessionId,
    preferredMode: 'auto',
    preferredLanguage: 'auto',
    allowLongTermMemory: false,
    rememberedTopics: [],
    notes: [],
    updatedAt: new Date().toISOString(),
  };
}

function checkSessionAccess(
  conversation: Conversation,
  sessionId?: string,
  allowAdminBypass = false
): boolean {
  if (allowAdminBypass) return true;
  if (!conversation.visitorSessionId) return true;
  if (!sessionId) return false;
  return conversation.visitorSessionId === sessionId;
}

class LocalConversationStore implements ConversationStore {
  public readonly backendName = 'local-fallback' as const;
  private writeQueue: Promise<unknown> = Promise.resolve();
  private cachedDb: LocalConversationDb | null = null;

  private async readDbFromDisk(): Promise<LocalConversationDb> {
    if (this.cachedDb) return this.cachedDb;
    await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
    try {
      const raw = await fs.readFile(LOCAL_CONV_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LocalConversationDb>;
      this.cachedDb = {
        conversations: parsed.conversations ?? [],
        messages: parsed.messages ?? [],
        visitorMemories: parsed.visitorMemories ?? [],
      };
      return this.cachedDb;
    } catch {
      this.cachedDb = { conversations: [], messages: [], visitorMemories: [] };
      return this.cachedDb;
    }
  }

  private async readDb(): Promise<LocalConversationDb> {
    await this.writeQueue.catch(() => undefined);
    return this.readDbFromDisk();
  }

  private async mutateDb<T>(
    fn: (db: LocalConversationDb) => T | Promise<T>
  ): Promise<T> {
    const run = this.writeQueue.then(async () => {
      const db = await this.readDbFromDisk();
      const result = await fn(db);
      this.cachedDb = db;
      const tmpPath = `${LOCAL_CONV_PATH}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      await fs.writeFile(tmpPath, JSON.stringify(db), 'utf8');
      await fs.rename(tmpPath, LOCAL_CONV_PATH);
      return result;
    });
    this.writeQueue = run.catch(() => undefined);
    return run;
  }

  public async listConversations(params?: {
    q?: string;
    sessionId?: string;
    limit?: number;
  }): Promise<Conversation[]> {
    const db = await this.readDb();
    const qLower = params?.q?.trim().toLowerCase() ?? '';
    const limit = params?.limit ?? 40;

    return db.conversations
      .filter((c) => checkSessionAccess(c, params?.sessionId))
      .filter((c) => {
        if (!qLower) return true;
        const convMsgs = db.messages
          .filter((m) => m.conversationId === c.id)
          .map((m) => m.content)
          .join(' ');
        const haystack =
          `${c.title} ${c.summary ?? ''} ${c.activeTopic ?? ''} ${convMsgs}`.toLowerCase();
        return haystack.includes(qLower);
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, limit);
  }

  public async getConversation(
    id: string,
    sessionId?: string,
    allowAdminBypass = false
  ): Promise<ConversationDetail | null> {
    const db = await this.readDb();
    const conversation = db.conversations.find((c) => c.id === id);
    if (
      !conversation ||
      !checkSessionAccess(conversation, sessionId, allowAdminBypass)
    ) {
      return null;
    }
    const messages = db.messages
      .filter((m) => m.conversationId === id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { conversation, messages };
  }

  public async ensureConversation(params: {
    conversationId?: string;
    sessionId?: string;
    title: string;
    mode: PersonalityMode;
    language: SupportedLanguage;
    memoryEnabled?: boolean;
  }): Promise<Conversation> {
    return this.mutateDb((db) => {
      if (params.conversationId) {
        const existing = db.conversations.find(
          (c) => c.id === params.conversationId
        );
        if (existing) {
          if (!checkSessionAccess(existing, params.sessionId)) {
            throw new Error('Conversation belongs to another visitor session.');
          }
          return existing;
        }
      }

      const now = new Date().toISOString();
      const created: Conversation = {
        id: params.conversationId ?? crypto.randomUUID(),
        title: params.title,
        personalityMode: params.mode,
        language: params.language,
        summary: null,
        activeTopic: null,
        visitorSessionId: params.sessionId ?? null,
        memoryEnabled: params.memoryEnabled ?? true,
        messageCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      db.conversations.push(created);
      return created;
    });
  }

  public async renameConversation(
    id: string,
    title: string,
    sessionId?: string
  ): Promise<Conversation | null> {
    return this.updateConversationMeta(id, { title: title.trim() }, sessionId);
  }

  public async updateConversationMeta(
    id: string,
    patch: Partial<{
      title: string;
      summary: string | null;
      activeTopic: string | null;
      lastDetectedLanguage: Conversation['lastDetectedLanguage'];
      personalityMode: PersonalityMode;
      language: SupportedLanguage;
      memoryEnabled: boolean;
    }>,
    sessionId?: string
  ): Promise<Conversation | null> {
    return this.mutateDb((db) => {
      const idx = db.conversations.findIndex((c) => c.id === id);
      if (idx < 0) return null;
      const current = db.conversations[idx]!;
      if (!checkSessionAccess(current, sessionId)) return null;

      const updated: Conversation = {
        ...current,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      db.conversations[idx] = updated;
      return updated;
    });
  }

  public async clearConversation(
    id: string,
    sessionId?: string
  ): Promise<Conversation | null> {
    return this.mutateDb((db) => {
      const idx = db.conversations.findIndex((c) => c.id === id);
      if (idx < 0) return null;
      const current = db.conversations[idx]!;
      if (!checkSessionAccess(current, sessionId)) return null;

      db.messages = db.messages.filter((m) => m.conversationId !== id);
      const reset: Conversation = {
        ...current,
        title: 'New Conversation',
        summary: null,
        activeTopic: null,
        messageCount: 0,
        updatedAt: new Date().toISOString(),
      };
      db.conversations[idx] = reset;
      return reset;
    });
  }

  public async appendMessage(msg: ChatMessage): Promise<ChatMessage> {
    return this.mutateDb((db) => {
      db.messages.push(msg);
      const conv = db.conversations.find((c) => c.id === msg.conversationId);
      if (conv) {
        conv.messageCount = db.messages.filter(
          (m) => m.conversationId === conv.id
        ).length;
        conv.updatedAt = msg.createdAt;
      }
      return msg;
    });
  }

  public async setMessageFeedback(
    conversationId: string,
    messageId: string,
    feedback: MessageFeedback | null,
    sessionId?: string
  ): Promise<ChatMessage | null> {
    return this.mutateDb((db) => {
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv || !checkSessionAccess(conv, sessionId)) return null;

      const idx = db.messages.findIndex(
        (m) => m.id === messageId && m.conversationId === conversationId
      );
      if (idx < 0) return null;
      const updated: ChatMessage = {
        ...db.messages[idx]!,
        feedback,
      };
      db.messages[idx] = updated;
      return updated;
    });
  }

  public async deleteConversation(
    id: string,
    sessionId?: string
  ): Promise<boolean> {
    return this.mutateDb((db) => {
      const target = db.conversations.find((c) => c.id === id);
      if (!target || !checkSessionAccess(target, sessionId)) return false;

      db.conversations = db.conversations.filter((c) => c.id !== id);
      db.messages = db.messages.filter((m) => m.conversationId !== id);
      return true;
    });
  }

  public async getVisitorMemory(sessionId: string): Promise<VisitorMemoryProfile> {
    const db = await this.readDb();
    return (
      db.visitorMemories.find((m) => m.sessionId === sessionId) ??
      defaultVisitorMemory(sessionId)
    );
  }

  public async updateVisitorMemory(
    sessionId: string,
    patch: Partial<
      Pick<
        VisitorMemoryProfile,
        | 'preferredMode'
        | 'preferredLanguage'
        | 'allowLongTermMemory'
        | 'rememberedTopics'
        | 'notes'
      >
    >
  ): Promise<VisitorMemoryProfile> {
    return this.mutateDb((db) => {
      const idx = db.visitorMemories.findIndex((m) => m.sessionId === sessionId);
      const base = idx >= 0 ? db.visitorMemories[idx]! : defaultVisitorMemory(sessionId);
      const next: VisitorMemoryProfile = {
        ...base,
        ...patch,
        sessionId,
        updatedAt: new Date().toISOString(),
      };
      if (idx >= 0) db.visitorMemories[idx] = next;
      else db.visitorMemories.push(next);
      return next;
    });
  }

  public async clearVisitorMemory(sessionId: string): Promise<VisitorMemoryProfile> {
    return this.mutateDb((db) => {
      const fresh = defaultVisitorMemory(sessionId);
      db.visitorMemories = db.visitorMemories.filter(
        (m) => m.sessionId !== sessionId
      );
      return fresh;
    });
  }

  public async getAdminSnapshot(): Promise<{
    conversations: Conversation[];
    messages: ChatMessage[];
    visitorMemories: VisitorMemoryProfile[];
  }> {
    const db = await this.readDb();
    return {
      conversations: [...db.conversations].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      ),
      messages: [...db.messages],
      visitorMemories: [...db.visitorMemories],
    };
  }
}

class SupabaseConversationStore implements ConversationStore {
  public readonly backendName = 'supabase' as const;
  private readonly client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  private mapConversation(
    row: Record<string, unknown>,
    summary?: string | null,
    messageCount = 0
  ): Conversation {
    return {
      id: String(row.id),
      title: String(row.title),
      personalityMode: row.personality_mode as PersonalityMode,
      language: row.language as SupportedLanguage,
      summary: summary ?? null,
      activeTopic: row.active_topic ? String(row.active_topic) : null,
      visitorSessionId: row.visitor_session_id
        ? String(row.visitor_session_id)
        : null,
      memoryEnabled:
        row.memory_enabled === undefined ? true : Boolean(row.memory_enabled),
      messageCount,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapMessage(row: Record<string, unknown>): ChatMessage {
    const meta = (row.metadata as Record<string, unknown>) ?? {};
    return {
      id: String(row.id),
      conversationId: String(row.conversation_id),
      role: row.role as ChatMessage['role'],
      content: String(row.content),
      detectedLanguage:
        (row.detected_language as ChatMessage['detectedLanguage']) ?? undefined,
      effectiveMode:
        (row.effective_mode as ChatMessage['effectiveMode']) ?? undefined,
      intent: meta.intent as ChatMessage['intent'],
      sources: meta.sources as ChatMessage['sources'],
      ragDiagnostics: meta.ragDiagnostics as ChatMessage['ragDiagnostics'],
      followUpSuggestions: Array.isArray(row.follow_up_suggestions)
        ? (row.follow_up_suggestions as string[])
        : (meta.followUpSuggestions as string[] | undefined),
      feedback: (row.feedback as MessageFeedback | null) ?? null,
      regeneratedFromId: row.regenerated_from_id
        ? String(row.regenerated_from_id)
        : null,
      usage: meta.usage as ChatMessage['usage'],
      model: meta.model as string | undefined,
      provider: meta.provider as string | undefined,
      createdAt: String(row.created_at),
    };
  }

  public async listConversations(params?: {
    q?: string;
    sessionId?: string;
    limit?: number;
  }): Promise<Conversation[]> {
    let query = this.client
      .from('conversations')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(params?.limit ?? 40);

    if (params?.sessionId) {
      query = query.or(
        `visitor_session_id.eq.${params.sessionId},visitor_session_id.is.null`
      );
    } else {
      query = query.is('visitor_session_id', null);
    }

    if (params?.q?.trim()) {
      query = query.ilike('title', `%${params.q.trim()}%`);
    }

    const { data, error } = await query;
    if (error) throw new Error(`Supabase listConversations failed: ${error.message}`);

    return (data ?? []).map((row) =>
      this.mapConversation(row as Record<string, unknown>)
    );
  }

  public async getConversation(
    id: string,
    sessionId?: string,
    allowAdminBypass = false
  ): Promise<ConversationDetail | null> {
    const { data: convRow, error: convErr } = await this.client
      .from('conversations')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (convErr) throw new Error(`Supabase getConversation failed: ${convErr.message}`);
    if (!convRow) return null;

    const { data: sumRow } = await this.client
      .from('chat_history_summaries')
      .select('summary, message_count')
      .eq('conversation_id', id)
      .maybeSingle();

    const { data: msgRows, error: msgErr } = await this.client
      .from('messages')
      .select('*')
      .eq('conversation_id', id)
      .order('created_at', { ascending: true });

    if (msgErr) throw new Error(`Supabase getMessages failed: ${msgErr.message}`);

    const messages = (msgRows ?? []).map((r) =>
      this.mapMessage(r as Record<string, unknown>)
    );
    const conversation = this.mapConversation(
      convRow as Record<string, unknown>,
      sumRow?.summary ? String(sumRow.summary) : null,
      messages.length
    );

    if (!checkSessionAccess(conversation, sessionId, allowAdminBypass)) {
      return null;
    }

    return { conversation, messages };
  }

  public async ensureConversation(params: {
    conversationId?: string;
    sessionId?: string;
    title: string;
    mode: PersonalityMode;
    language: SupportedLanguage;
    memoryEnabled?: boolean;
  }): Promise<Conversation> {
    if (params.conversationId) {
      const existing = await this.getConversation(
        params.conversationId,
        params.sessionId
      );
      if (existing) return existing.conversation;
    }

    const id = params.conversationId ?? crypto.randomUUID();
    const { data, error } = await this.client
      .from('conversations')
      .insert({
        id,
        title: params.title,
        personality_mode: params.mode,
        language: params.language,
        visitor_session_id: params.sessionId ?? null,
        memory_enabled: params.memoryEnabled ?? true,
      })
      .select('*')
      .single();

    if (error) throw new Error(`Supabase createConversation failed: ${error.message}`);
    return this.mapConversation(data as Record<string, unknown>);
  }

  public async renameConversation(
    id: string,
    title: string,
    sessionId?: string
  ): Promise<Conversation | null> {
    return this.updateConversationMeta(id, { title: title.trim() }, sessionId);
  }

  public async updateConversationMeta(
    id: string,
    patch: Partial<{
      title: string;
      summary: string | null;
      activeTopic: string | null;
      lastDetectedLanguage: Conversation['lastDetectedLanguage'];
      personalityMode: PersonalityMode;
      language: SupportedLanguage;
      memoryEnabled: boolean;
    }>,
    sessionId?: string
  ): Promise<Conversation | null> {
    const existing = await this.getConversation(id, sessionId);
    if (!existing) return null;

    const dbPatch: Record<string, unknown> = {};
    if (patch.title !== undefined) dbPatch.title = patch.title;
    if (patch.activeTopic !== undefined) dbPatch.active_topic = patch.activeTopic;
    if (patch.personalityMode !== undefined) {
      dbPatch.personality_mode = patch.personalityMode;
    }
    if (patch.language !== undefined) dbPatch.language = patch.language;
    if (patch.memoryEnabled !== undefined) {
      dbPatch.memory_enabled = patch.memoryEnabled;
    }

    if (Object.keys(dbPatch).length > 0) {
      await this.client.from('conversations').update(dbPatch).eq('id', id);
    }

    if (patch.summary !== undefined) {
      if (patch.summary === null) {
        await this.client
          .from('chat_history_summaries')
          .delete()
          .eq('conversation_id', id);
      } else {
        await this.client.from('chat_history_summaries').upsert(
          {
            conversation_id: id,
            summary: patch.summary,
            message_count: existing.messages.length,
          },
          { onConflict: 'conversation_id' }
        );
      }
    }

    const refreshed = await this.getConversation(id, sessionId);
    return refreshed?.conversation ?? null;
  }

  public async clearConversation(
    id: string,
    sessionId?: string
  ): Promise<Conversation | null> {
    const existing = await this.getConversation(id, sessionId);
    if (!existing) return null;

    await this.client.from('messages').delete().eq('conversation_id', id);
    await this.client
      .from('chat_history_summaries')
      .delete()
      .eq('conversation_id', id);

    return this.updateConversationMeta(
      id,
      { title: 'New Conversation', activeTopic: null, summary: null },
      sessionId
    );
  }

  public async appendMessage(msg: ChatMessage): Promise<ChatMessage> {
    const { error } = await this.client.from('messages').insert({
      id: msg.id,
      conversation_id: msg.conversationId,
      role: msg.role,
      content: msg.content,
      detected_language: msg.detectedLanguage ?? null,
      effective_mode: msg.effectiveMode ?? null,
      feedback: msg.feedback ?? null,
      follow_up_suggestions: msg.followUpSuggestions ?? [],
      regenerated_from_id: msg.regeneratedFromId ?? null,
      metadata: {
        intent: msg.intent,
        sources: msg.sources,
        ragDiagnostics: msg.ragDiagnostics,
        followUpSuggestions: msg.followUpSuggestions,
        usage: msg.usage,
        model: msg.model,
        provider: msg.provider,
      },
      created_at: msg.createdAt,
    });

    if (error) throw new Error(`Supabase appendMessage failed: ${error.message}`);

    await this.client
      .from('conversations')
      .update({ updated_at: msg.createdAt })
      .eq('id', msg.conversationId);

    return msg;
  }

  public async setMessageFeedback(
    conversationId: string,
    messageId: string,
    feedback: MessageFeedback | null,
    sessionId?: string
  ): Promise<ChatMessage | null> {
    const conv = await this.getConversation(conversationId, sessionId);
    if (!conv) return null;

    const { data, error } = await this.client
      .from('messages')
      .update({ feedback })
      .eq('id', messageId)
      .eq('conversation_id', conversationId)
      .select('*')
      .maybeSingle();

    if (error) throw new Error(`Supabase setMessageFeedback failed: ${error.message}`);
    return data ? this.mapMessage(data as Record<string, unknown>) : null;
  }

  public async deleteConversation(
    id: string,
    sessionId?: string
  ): Promise<boolean> {
    const existing = await this.getConversation(id, sessionId);
    if (!existing) return false;

    const { error, count } = await this.client
      .from('conversations')
      .delete({ count: 'exact' })
      .eq('id', id);

    if (error) throw new Error(`Supabase deleteConversation failed: ${error.message}`);
    return (count ?? 0) > 0;
  }

  public async getVisitorMemory(sessionId: string): Promise<VisitorMemoryProfile> {
    const { data } = await this.client
      .from('visitor_memory_profiles')
      .select('*')
      .eq('session_id', sessionId)
      .maybeSingle();

    if (!data) return defaultVisitorMemory(sessionId);

    return {
      sessionId: String(data.session_id),
      preferredMode: data.preferred_mode as PersonalityMode,
      preferredLanguage: data.preferred_language as SupportedLanguage,
      allowLongTermMemory: Boolean(data.allow_long_term_memory),
      rememberedTopics: Array.isArray(data.remembered_topics)
        ? (data.remembered_topics as string[])
        : [],
      notes: Array.isArray(data.notes) ? (data.notes as string[]) : [],
      updatedAt: String(data.updated_at),
    };
  }

  public async updateVisitorMemory(
    sessionId: string,
    patch: Partial<
      Pick<
        VisitorMemoryProfile,
        | 'preferredMode'
        | 'preferredLanguage'
        | 'allowLongTermMemory'
        | 'rememberedTopics'
        | 'notes'
      >
    >
  ): Promise<VisitorMemoryProfile> {
    const current = await this.getVisitorMemory(sessionId);
    const merged: VisitorMemoryProfile = {
      ...current,
      ...patch,
      sessionId,
      updatedAt: new Date().toISOString(),
    };

    const { error } = await this.client.from('visitor_memory_profiles').upsert(
      {
        session_id: sessionId,
        preferred_mode: merged.preferredMode,
        preferred_language: merged.preferredLanguage,
        allow_long_term_memory: merged.allowLongTermMemory,
        remembered_topics: merged.rememberedTopics,
        notes: merged.notes,
      },
      { onConflict: 'session_id' }
    );

    if (error) throw new Error(`Supabase updateVisitorMemory failed: ${error.message}`);
    return merged;
  }

  public async clearVisitorMemory(sessionId: string): Promise<VisitorMemoryProfile> {
    await this.client
      .from('visitor_memory_profiles')
      .delete()
      .eq('session_id', sessionId);
    return defaultVisitorMemory(sessionId);
  }

  public async getAdminSnapshot(): Promise<{
    conversations: Conversation[];
    messages: ChatMessage[];
    visitorMemories: VisitorMemoryProfile[];
  }> {
    const [convRes, msgRes, memRes] = await Promise.all([
      this.client
        .from('conversations')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(200),
      this.client
        .from('messages')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1000),
      this.client.from('visitor_memory_profiles').select('*').limit(500),
    ]);

    const conversations: Conversation[] = (convRes.data ?? []).map((row) => ({
      id: String(row.id),
      title: String(row.title),
      personalityMode: (row.personality_mode as PersonalityMode) ?? 'auto',
      language: (row.language as SupportedLanguage) ?? 'auto',
      lastDetectedLanguage: (row.last_detected_language as Conversation['lastDetectedLanguage']) ?? null,
      visitorSessionId: row.visitor_session_id ? String(row.visitor_session_id) : null,
      summary: row.summary ? String(row.summary) : null,
      activeTopic: row.active_topic ? String(row.active_topic) : null,
      memoryEnabled: row.memory_enabled !== false,
      messageCount: Number(row.message_count ?? 0),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }));

    const messages: ChatMessage[] = (msgRes.data ?? []).map((row) => ({
      id: String(row.id),
      conversationId: String(row.conversation_id),
      role: row.role as ChatMessage['role'],
      content: String(row.content),
      detectedLanguage: row.detected_language as ChatMessage['detectedLanguage'],
      effectiveMode: row.effective_mode as ChatMessage['effectiveMode'],
      intent: row.intent as ChatMessage['intent'],
      sources: Array.isArray(row.sources) ? (row.sources as ChatMessage['sources']) : undefined,
      feedback: (row.feedback as ChatMessage['feedback']) ?? null,
      regeneratedFromId: row.regenerated_from_id ? String(row.regenerated_from_id) : null,
      usage: (row.usage as ChatMessage['usage']) ?? undefined,
      model: row.model ? String(row.model) : undefined,
      provider: row.provider ? String(row.provider) : undefined,
      createdAt: String(row.created_at),
    }));

    const visitorMemories: VisitorMemoryProfile[] = (memRes.data ?? []).map((row) => ({
      sessionId: String(row.session_id),
      preferredMode: (row.preferred_mode as PersonalityMode) ?? 'auto',
      preferredLanguage: (row.preferred_language as SupportedLanguage) ?? 'auto',
      allowLongTermMemory: Boolean(row.allow_long_term_memory),
      rememberedTopics: Array.isArray(row.remembered_topics)
        ? (row.remembered_topics as string[])
        : [],
      notes: Array.isArray(row.notes) ? (row.notes as string[]) : [],
      updatedAt: String(row.updated_at),
    }));

    return { conversations, messages, visitorMemories };
  }
}

const localStore = new LocalConversationStore();
const supaStore = supabaseAdmin ? new SupabaseConversationStore(supabaseAdmin) : null;

export function getConversationStore(): ConversationStore {
  return supaStore ?? localStore;
}
