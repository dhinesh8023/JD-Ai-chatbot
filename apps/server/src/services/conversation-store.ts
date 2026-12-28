import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ChatMessage,
  Conversation,
  ConversationDetail,
  PersonalityMode,
  SupportedLanguage,
} from '@jd-ai/shared';
import { supabaseAdmin } from '../config/supabase.js';

export interface ConversationStore {
  readonly backendName: 'supabase' | 'local-fallback';
  listConversations(limit?: number): Promise<Conversation[]>;
  getConversation(id: string): Promise<ConversationDetail | null>;
  ensureConversation(params: {
    conversationId?: string;
    title: string;
    mode: PersonalityMode;
    language: SupportedLanguage;
  }): Promise<Conversation>;
  appendMessage(msg: ChatMessage): Promise<ChatMessage>;
  deleteConversation(id: string): Promise<boolean>;
}

interface LocalConversationDb {
  conversations: Conversation[];
  messages: ChatMessage[];
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_DATA_DIR = path.resolve(__dirname, '../../.local-data');
const LOCAL_CONV_PATH = path.join(LOCAL_DATA_DIR, 'conversations-db.json');

class LocalConversationStore implements ConversationStore {
  public readonly backendName = 'local-fallback' as const;
  private writeQueue: Promise<unknown> = Promise.resolve();

  private async readDb(): Promise<LocalConversationDb> {
    await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
    try {
      const raw = await fs.readFile(LOCAL_CONV_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LocalConversationDb>;
      return {
        conversations: parsed.conversations ?? [],
        messages: parsed.messages ?? [],
      };
    } catch {
      return { conversations: [], messages: [] };
    }
  }

  private async mutateDb<T>(
    fn: (db: LocalConversationDb) => T | Promise<T>
  ): Promise<T> {
    const run = this.writeQueue.then(async () => {
      const db = await this.readDb();
      const result = await fn(db);
      await fs.writeFile(LOCAL_CONV_PATH, JSON.stringify(db, null, 2), 'utf8');
      return result;
    });
    this.writeQueue = run.catch(() => undefined);
    return run;
  }

  public async listConversations(limit = 30): Promise<Conversation[]> {
    const db = await this.readDb();
    return [...db.conversations]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, limit);
  }

  public async getConversation(id: string): Promise<ConversationDetail | null> {
    const db = await this.readDb();
    const conversation = db.conversations.find((c) => c.id === id);
    if (!conversation) return null;
    const messages = db.messages
      .filter((m) => m.conversationId === id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { conversation, messages };
  }

  public async ensureConversation(params: {
    conversationId?: string;
    title: string;
    mode: PersonalityMode;
    language: SupportedLanguage;
  }): Promise<Conversation> {
    return this.mutateDb((db) => {
      if (params.conversationId) {
        const existing = db.conversations.find((c) => c.id === params.conversationId);
        if (existing) return existing;
      }

      const now = new Date().toISOString();
      const created: Conversation = {
        id: params.conversationId ?? crypto.randomUUID(),
        title: params.title,
        personalityMode: params.mode,
        language: params.language,
        messageCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      db.conversations.push(created);
      return created;
    });
  }

  public async appendMessage(msg: ChatMessage): Promise<ChatMessage> {
    return this.mutateDb((db) => {
      db.messages.push(msg);
      const conv = db.conversations.find((c) => c.id === msg.conversationId);
      if (conv) {
        conv.messageCount += 1;
        conv.updatedAt = msg.createdAt;
      }
      return msg;
    });
  }

  public async deleteConversation(id: string): Promise<boolean> {
    return this.mutateDb((db) => {
      const before = db.conversations.length;
      db.conversations = db.conversations.filter((c) => c.id !== id);
      db.messages = db.messages.filter((m) => m.conversationId !== id);
      return db.conversations.length < before;
    });
  }
}

class SupabaseConversationStore implements ConversationStore {
  public readonly backendName = 'supabase' as const;
  private readonly client: SupabaseClient;

  constructor(client: SupabaseClient) {
    this.client = client;
  }

  public async listConversations(limit = 30): Promise<Conversation[]> {
    const { data, error } = await this.client
      .from('conversations')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(limit);

    if (error) throw new Error(`Supabase listConversations failed: ${error.message}`);

    return (data ?? []).map((row) => ({
      id: String(row.id),
      title: String(row.title),
      personalityMode: row.personality_mode as PersonalityMode,
      language: row.language as SupportedLanguage,
      messageCount: 0,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }));
  }

  public async getConversation(id: string): Promise<ConversationDetail | null> {
    const { data: convRow, error: convErr } = await this.client
      .from('conversations')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (convErr) throw new Error(`Supabase getConversation failed: ${convErr.message}`);
    if (!convRow) return null;

    const { data: msgRows, error: msgErr } = await this.client
      .from('messages')
      .select('*')
      .eq('conversation_id', id)
      .order('created_at', { ascending: true });

    if (msgErr) throw new Error(`Supabase getMessages failed: ${msgErr.message}`);

    const messages: ChatMessage[] = (msgRows ?? []).map((row) => {
      const meta = (row.metadata as Record<string, unknown>) ?? {};
      return {
        id: String(row.id),
        conversationId: String(row.conversation_id),
        role: row.role as ChatMessage['role'],
        content: String(row.content),
        detectedLanguage: (row.detected_language as ChatMessage['detectedLanguage']) ?? undefined,
        effectiveMode: (row.effective_mode as ChatMessage['effectiveMode']) ?? undefined,
        intent: meta.intent as ChatMessage['intent'],
        sources: meta.sources as ChatMessage['sources'],
        ragDiagnostics: meta.ragDiagnostics as ChatMessage['ragDiagnostics'],
        usage: meta.usage as ChatMessage['usage'],
        model: meta.model as string | undefined,
        provider: meta.provider as string | undefined,
        createdAt: String(row.created_at),
      };
    });

    return {
      conversation: {
        id: String(convRow.id),
        title: String(convRow.title),
        personalityMode: convRow.personality_mode as PersonalityMode,
        language: convRow.language as SupportedLanguage,
        messageCount: messages.length,
        createdAt: String(convRow.created_at),
        updatedAt: String(convRow.updated_at),
      },
      messages,
    };
  }

  public async ensureConversation(params: {
    conversationId?: string;
    title: string;
    mode: PersonalityMode;
    language: SupportedLanguage;
  }): Promise<Conversation> {
    if (params.conversationId) {
      const { data: existing } = await this.client
        .from('conversations')
        .select('*')
        .eq('id', params.conversationId)
        .maybeSingle();

      if (existing) {
        return {
          id: String(existing.id),
          title: String(existing.title),
          personalityMode: existing.personality_mode as PersonalityMode,
          language: existing.language as SupportedLanguage,
          messageCount: 0,
          createdAt: String(existing.created_at),
          updatedAt: String(existing.updated_at),
        };
      }
    }

    const id = params.conversationId ?? crypto.randomUUID();
    const { data, error } = await this.client
      .from('conversations')
      .insert({
        id,
        title: params.title,
        personality_mode: params.mode,
        language: params.language,
      })
      .select('*')
      .single();

    if (error) throw new Error(`Supabase createConversation failed: ${error.message}`);

    return {
      id: String(data.id),
      title: String(data.title),
      personalityMode: data.personality_mode as PersonalityMode,
      language: data.language as SupportedLanguage,
      messageCount: 0,
      createdAt: String(data.created_at),
      updatedAt: String(data.updated_at),
    };
  }

  public async appendMessage(msg: ChatMessage): Promise<ChatMessage> {
    const { error } = await this.client.from('messages').insert({
      id: msg.id,
      conversation_id: msg.conversationId,
      role: msg.role,
      content: msg.content,
      detected_language: msg.detectedLanguage ?? null,
      effective_mode: msg.effectiveMode ?? null,
      metadata: {
        intent: msg.intent,
        sources: msg.sources,
        ragDiagnostics: msg.ragDiagnostics,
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

  public async deleteConversation(id: string): Promise<boolean> {
    const { error, count } = await this.client
      .from('conversations')
      .delete({ count: 'exact' })
      .eq('id', id);

    if (error) throw new Error(`Supabase deleteConversation failed: ${error.message}`);
    return (count ?? 0) > 0;
  }
}

const localStore = new LocalConversationStore();
const supaStore = supabaseAdmin ? new SupabaseConversationStore(supabaseAdmin) : null;

export function getConversationStore(): ConversationStore {
  return supaStore ?? localStore;
}
