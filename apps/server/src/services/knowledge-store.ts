import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cosineSimilarity } from '@jd-ai/ai-core';
import type {
  DocumentProcessingStatus,
  DocumentSourceCategory,
  KnowledgeCategory,
  KnowledgeChunkRecord,
  KnowledgeDocument,
  KnowledgeItem,
  PipelineStepTrace,
  SupportedDocumentFormat,
  VerificationStatus,
} from '@jd-ai/shared';
import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';

export interface StoredChunk extends KnowledgeChunkRecord {
  embedding: number[];
}

export interface CreateKnowledgeItemInput {
  id: string;
  title: string;
  category: KnowledgeCategory;
  content: string;
  summary: string | null;
  tags: string[];
  verificationStatus: VerificationStatus;
  isPublic: boolean;
  allowPublicOverride: boolean;
  ragEnabled: boolean;
  sourceUrl: string | null;
}

export interface CreateKnowledgeDocumentInput {
  id: string;
  title: string;
  fileName: string;
  fileType: SupportedDocumentFormat;
  storagePath: string;
  fileSizeBytes: number;
  sourceCategory: DocumentSourceCategory;
  category: KnowledgeCategory;
  status: DocumentProcessingStatus;
  verificationStatus: VerificationStatus;
  isPublic: boolean;
  allowPublicOverride: boolean;
  ragEnabled: boolean;
  extractedText: string | null;
  cleanedText: string | null;
  pipelineSteps: PipelineStepTrace[];
}

export interface StoredDocumentFull extends KnowledgeDocument {
  extractedText: string | null;
  cleanedText: string | null;
}

export interface KnowledgeStore {
  readonly backendName: 'supabase-pgvector' | 'local-fallback';
  listItems(): Promise<KnowledgeItem[]>;
  getItem(id: string): Promise<KnowledgeItem | null>;
  upsertItem(item: KnowledgeItem): Promise<KnowledgeItem>;
  deleteItem(id: string): Promise<boolean>;

  listDocuments(): Promise<StoredDocumentFull[]>;
  getDocument(id: string): Promise<StoredDocumentFull | null>;
  upsertDocument(doc: StoredDocumentFull): Promise<StoredDocumentFull>;
  deleteDocument(id: string): Promise<boolean>;

  listChunks(filter?: {
    knowledgeItemId?: string;
    documentId?: string;
  }): Promise<StoredChunk[]>;
  replaceChunksForSource(
    source: { sourceType: 'knowledge_item' | 'document'; sourceId: string },
    chunks: StoredChunk[]
  ): Promise<void>;
  updateChunksMetadataForSource(
    source: { sourceType: 'knowledge_item' | 'document'; sourceId: string },
    patch: Partial<
      Pick<
        StoredChunk,
        | 'title'
        | 'category'
        | 'verificationStatus'
        | 'isPublic'
        | 'allowPublicOverride'
        | 'ragEnabled'
      >
    >
  ): Promise<void>;

  saveBinaryFile(storagePath: string, buffer: Buffer, mimeType: string): Promise<void>;
  deleteBinaryFile(storagePath: string): Promise<void>;

  vectorSearch(params: {
    queryEmbedding: number[];
    limit: number;
    category?: KnowledgeCategory;
  }): Promise<Array<{ chunk: StoredChunk; similarity: number }>>;
}

interface LocalDbShape {
  items: KnowledgeItem[];
  documents: StoredDocumentFull[];
  chunks: StoredChunk[];
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_DATA_DIR = path.resolve(__dirname, '../../.local-data');
const LOCAL_DB_PATH = path.join(LOCAL_DATA_DIR, 'knowledge-db.json');
const LOCAL_UPLOADS_DIR = path.join(LOCAL_DATA_DIR, 'uploads');

export class LocalKnowledgeStore implements KnowledgeStore {
  public readonly backendName = 'local-fallback' as const;
  private writeQueue: Promise<unknown> = Promise.resolve();

  private async ensureDirs(): Promise<void> {
    await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
    await fs.mkdir(LOCAL_UPLOADS_DIR, { recursive: true });
  }

  private async readDb(): Promise<LocalDbShape> {
    await this.ensureDirs();
    try {
      const raw = await fs.readFile(LOCAL_DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LocalDbShape>;
      return {
        items: parsed.items ?? [],
        documents: parsed.documents ?? [],
        chunks: parsed.chunks ?? [],
      };
    } catch {
      return { items: [], documents: [], chunks: [] };
    }
  }

  private async mutateDb<T>(fn: (db: LocalDbShape) => T | Promise<T>): Promise<T> {
    const run = this.writeQueue.then(async () => {
      const db = await this.readDb();
      const result = await fn(db);
      await fs.writeFile(LOCAL_DB_PATH, JSON.stringify(db, null, 2), 'utf8');
      return result;
    });
    this.writeQueue = run.catch(() => undefined);
    return run;
  }

  public async listItems(): Promise<KnowledgeItem[]> {
    const db = await this.readDb();
    return [...db.items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public async getItem(id: string): Promise<KnowledgeItem | null> {
    const db = await this.readDb();
    return db.items.find((i) => i.id === id) ?? null;
  }

  public async upsertItem(item: KnowledgeItem): Promise<KnowledgeItem> {
    return this.mutateDb((db) => {
      const idx = db.items.findIndex((i) => i.id === item.id);
      if (idx >= 0) {
        db.items[idx] = item;
      } else {
        db.items.push(item);
      }
      return item;
    });
  }

  public async deleteItem(id: string): Promise<boolean> {
    return this.mutateDb((db) => {
      const before = db.items.length;
      db.items = db.items.filter((i) => i.id !== id);
      db.chunks = db.chunks.filter((c) => c.knowledgeItemId !== id);
      return db.items.length < before;
    });
  }

  public async listDocuments(): Promise<StoredDocumentFull[]> {
    const db = await this.readDb();
    return [...db.documents].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public async getDocument(id: string): Promise<StoredDocumentFull | null> {
    const db = await this.readDb();
    return db.documents.find((d) => d.id === id) ?? null;
  }

  public async upsertDocument(doc: StoredDocumentFull): Promise<StoredDocumentFull> {
    return this.mutateDb((db) => {
      const idx = db.documents.findIndex((d) => d.id === doc.id);
      if (idx >= 0) {
        db.documents[idx] = doc;
      } else {
        db.documents.push(doc);
      }
      return doc;
    });
  }

  public async deleteDocument(id: string): Promise<boolean> {
    return this.mutateDb((db) => {
      const before = db.documents.length;
      db.documents = db.documents.filter((d) => d.id !== id);
      db.chunks = db.chunks.filter((c) => c.documentId !== id);
      return db.documents.length < before;
    });
  }

  public async listChunks(filter?: {
    knowledgeItemId?: string;
    documentId?: string;
  }): Promise<StoredChunk[]> {
    const db = await this.readDb();
    return db.chunks
      .filter((chunk) => {
        if (filter?.knowledgeItemId && chunk.knowledgeItemId !== filter.knowledgeItemId) {
          return false;
        }
        if (filter?.documentId && chunk.documentId !== filter.documentId) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.chunkIndex - b.chunkIndex);
  }

  public async replaceChunksForSource(
    source: { sourceType: 'knowledge_item' | 'document'; sourceId: string },
    chunks: StoredChunk[]
  ): Promise<void> {
    await this.mutateDb((db) => {
      db.chunks = db.chunks.filter((c) =>
        source.sourceType === 'knowledge_item'
          ? c.knowledgeItemId !== source.sourceId
          : c.documentId !== source.sourceId
      );
      db.chunks.push(...chunks);
    });
  }

  public async updateChunksMetadataForSource(
    source: { sourceType: 'knowledge_item' | 'document'; sourceId: string },
    patch: Partial<
      Pick<
        StoredChunk,
        | 'title'
        | 'category'
        | 'verificationStatus'
        | 'isPublic'
        | 'allowPublicOverride'
        | 'ragEnabled'
      >
    >
  ): Promise<void> {
    await this.mutateDb((db) => {
      const now = new Date().toISOString();
      db.chunks = db.chunks.map((chunk) => {
        const matches =
          source.sourceType === 'knowledge_item'
            ? chunk.knowledgeItemId === source.sourceId
            : chunk.documentId === source.sourceId;
        if (!matches) return chunk;
        return {
          ...chunk,
          ...patch,
          updatedAt: now,
        };
      });
    });
  }

  public async saveBinaryFile(storagePath: string, buffer: Buffer): Promise<void> {
    await this.ensureDirs();
    const safeName = storagePath.replace(/[^a-zA-Z0-9._/-]/g, '_');
    const target = path.join(LOCAL_UPLOADS_DIR, safeName);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buffer);
  }

  public async deleteBinaryFile(storagePath: string): Promise<void> {
    const safeName = storagePath.replace(/[^a-zA-Z0-9._/-]/g, '_');
    const target = path.join(LOCAL_UPLOADS_DIR, safeName);
    await fs.rm(target, { force: true }).catch(() => undefined);
  }

  public async vectorSearch(params: {
    queryEmbedding: number[];
    limit: number;
    category?: KnowledgeCategory;
  }): Promise<Array<{ chunk: StoredChunk; similarity: number }>> {
    const db = await this.readDb();
    const docStatusMap = new Map<string, DocumentProcessingStatus>(
      db.documents.map((d) => [d.id, d.status])
    );

    const candidates = db.chunks.filter((chunk) => {
      if (params.category && chunk.category !== params.category) return false;
      if (chunk.sourceType === 'document' && chunk.documentId) {
        if (docStatusMap.get(chunk.documentId) !== 'indexed') return false;
      }
      return true;
    });

    return candidates
      .map((chunk) => ({
        chunk,
        similarity: cosineSimilarity(params.queryEmbedding, chunk.embedding),
      }))
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, params.limit);
  }
}

function mapItemRow(row: Record<string, unknown>, chunkCount = 0): KnowledgeItem {
  return {
    id: String(row.id),
    title: String(row.title),
    category: row.category as KnowledgeCategory,
    content: String(row.content),
    summary: row.summary ? String(row.summary) : null,
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    verificationStatus: row.verification_status as VerificationStatus,
    isPublic: Boolean(row.is_public),
    allowPublicOverride: Boolean(row.allow_public_override),
    ragEnabled: Boolean(row.rag_enabled),
    sourceUrl: row.source_url ? String(row.source_url) : null,
    chunkCount,
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapDocumentRow(row: Record<string, unknown>): StoredDocumentFull {
  const cleanedText = row.cleaned_text ? String(row.cleaned_text) : null;
  const extractedText = row.extracted_text ? String(row.extracted_text) : null;
  const previewSource = cleanedText ?? extractedText;

  return {
    id: String(row.id),
    title: String(row.title),
    fileName: String(row.file_name),
    fileType: row.file_type as SupportedDocumentFormat,
    storagePath: String(row.storage_path),
    fileSizeBytes: Number(row.file_size_bytes ?? 0),
    sourceCategory: row.source_category as DocumentSourceCategory,
    category: (row.category ?? 'personal_introduction') as KnowledgeCategory,
    status: row.status as DocumentProcessingStatus,
    chunkCount: Number(row.chunk_count ?? 0),
    errorMessage: row.error_message ? String(row.error_message) : null,
    verificationStatus: (row.verification_status ?? 'unverified') as VerificationStatus,
    isPublic: Boolean(row.is_public),
    allowPublicOverride: Boolean(row.allow_public_override),
    ragEnabled: Boolean(row.rag_enabled),
    extractedPreview: previewSource ? previewSource.slice(0, 500) : null,
    extractedText,
    cleanedText,
    pipelineSteps: Array.isArray(row.pipeline_steps)
      ? (row.pipeline_steps as PipelineStepTrace[])
      : [],
    indexedAt: row.indexed_at ? String(row.indexed_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapChunkRow(row: Record<string, unknown>): StoredChunk {
  let embedding: number[] = [];
  if (Array.isArray(row.embedding)) {
    embedding = row.embedding.map(Number);
  } else if (typeof row.embedding === 'string') {
    embedding = row.embedding
      .replace(/^\[|\]$/g, '')
      .split(',')
      .filter(Boolean)
      .map(Number);
  }

  return {
    id: String(row.id),
    sourceType: row.source_type as 'knowledge_item' | 'document',
    knowledgeItemId: row.knowledge_item_id ? String(row.knowledge_item_id) : null,
    documentId: row.document_id ? String(row.document_id) : null,
    chunkIndex: Number(row.chunk_index ?? 0),
    title: String(row.title),
    category: row.category as KnowledgeCategory,
    content: String(row.content),
    tokenEstimate: Number(row.token_estimate ?? 0),
    verificationStatus: row.verification_status as VerificationStatus,
    isPublic: Boolean(row.is_public),
    allowPublicOverride: Boolean(row.allow_public_override),
    ragEnabled: Boolean(row.rag_enabled),
    embeddingProvider: String(row.embedding_provider ?? 'gemini'),
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    embedding,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class SupabaseKnowledgeStore implements KnowledgeStore {
  public readonly backendName = 'supabase-pgvector' as const;
  private readonly client: SupabaseClient;
  private readonly bucket: string;

  constructor(client: SupabaseClient, bucket = env.SUPABASE_STORAGE_BUCKET) {
    this.client = client;
    this.bucket = bucket;
  }

  public async listItems(): Promise<KnowledgeItem[]> {
    const { data, error } = await this.client
      .from('knowledge_items')
      .select('*')
      .order('updated_at', { ascending: false });
    if (error) throw new Error(`Supabase listItems failed: ${error.message}`);

    const { data: chunks } = await this.client
      .from('knowledge_chunks')
      .select('knowledge_item_id');

    const counts = new Map<string, number>();
    for (const c of chunks ?? []) {
      const itemId = c.knowledge_item_id as string | null;
      if (itemId) counts.set(itemId, (counts.get(itemId) ?? 0) + 1);
    }

    return (data ?? []).map((row) =>
      mapItemRow(row as Record<string, unknown>, counts.get(String(row.id)) ?? 0)
    );
  }

  public async getItem(id: string): Promise<KnowledgeItem | null> {
    const { data, error } = await this.client
      .from('knowledge_items')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(`Supabase getItem failed: ${error.message}`);
    if (!data) return null;

    const { count } = await this.client
      .from('knowledge_chunks')
      .select('id', { count: 'exact', head: true })
      .eq('knowledge_item_id', id);

    return mapItemRow(data as Record<string, unknown>, count ?? 0);
  }

  public async upsertItem(item: KnowledgeItem): Promise<KnowledgeItem> {
    const { data, error } = await this.client
      .from('knowledge_items')
      .upsert({
        id: item.id,
        title: item.title,
        category: item.category,
        content: item.content,
        summary: item.summary,
        tags: item.tags,
        verification_status: item.verificationStatus,
        is_public: item.isPublic,
        allow_public_override: item.allowPublicOverride,
        rag_enabled: item.ragEnabled,
        source_url: item.sourceUrl,
        verified_at: item.verifiedAt,
      })
      .select('*')
      .single();

    if (error) throw new Error(`Supabase upsertItem failed: ${error.message}`);
    return mapItemRow(data as Record<string, unknown>, item.chunkCount);
  }

  public async deleteItem(id: string): Promise<boolean> {
    const { error, count } = await this.client
      .from('knowledge_items')
      .delete({ count: 'exact' })
      .eq('id', id);
    if (error) throw new Error(`Supabase deleteItem failed: ${error.message}`);
    return (count ?? 0) > 0;
  }

  public async listDocuments(): Promise<StoredDocumentFull[]> {
    const { data, error } = await this.client
      .from('knowledge_documents')
      .select('*')
      .order('updated_at', { ascending: false });
    if (error) throw new Error(`Supabase listDocuments failed: ${error.message}`);
    return (data ?? []).map((r) => mapDocumentRow(r as Record<string, unknown>));
  }

  public async getDocument(id: string): Promise<StoredDocumentFull | null> {
    const { data, error } = await this.client
      .from('knowledge_documents')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(`Supabase getDocument failed: ${error.message}`);
    return data ? mapDocumentRow(data as Record<string, unknown>) : null;
  }

  public async upsertDocument(doc: StoredDocumentFull): Promise<StoredDocumentFull> {
    const { data, error } = await this.client
      .from('knowledge_documents')
      .upsert({
        id: doc.id,
        title: doc.title,
        file_name: doc.fileName,
        file_type: doc.fileType,
        storage_path: doc.storagePath,
        file_size_bytes: doc.fileSizeBytes,
        source_category: doc.sourceCategory,
        category: doc.category,
        status: doc.status,
        chunk_count: doc.chunkCount,
        error_message: doc.errorMessage,
        verification_status: doc.verificationStatus,
        is_public: doc.isPublic,
        allow_public_override: doc.allowPublicOverride,
        rag_enabled: doc.ragEnabled,
        extracted_text: doc.extractedText,
        cleaned_text: doc.cleanedText,
        pipeline_steps: doc.pipelineSteps,
        indexed_at: doc.indexedAt,
      })
      .select('*')
      .single();

    if (error) throw new Error(`Supabase upsertDocument failed: ${error.message}`);
    return mapDocumentRow(data as Record<string, unknown>);
  }

  public async deleteDocument(id: string): Promise<boolean> {
    const { error, count } = await this.client
      .from('knowledge_documents')
      .delete({ count: 'exact' })
      .eq('id', id);
    if (error) throw new Error(`Supabase deleteDocument failed: ${error.message}`);
    return (count ?? 0) > 0;
  }

  public async listChunks(filter?: {
    knowledgeItemId?: string;
    documentId?: string;
  }): Promise<StoredChunk[]> {
    let query = this.client
      .from('knowledge_chunks')
      .select('*')
      .order('chunk_index', { ascending: true });

    if (filter?.knowledgeItemId) {
      query = query.eq('knowledge_item_id', filter.knowledgeItemId);
    }
    if (filter?.documentId) {
      query = query.eq('document_id', filter.documentId);
    }

    const { data, error } = await query;
    if (error) throw new Error(`Supabase listChunks failed: ${error.message}`);
    return (data ?? []).map((r) => mapChunkRow(r as Record<string, unknown>));
  }

  public async replaceChunksForSource(
    source: { sourceType: 'knowledge_item' | 'document'; sourceId: string },
    chunks: StoredChunk[]
  ): Promise<void> {
    const column =
      source.sourceType === 'knowledge_item' ? 'knowledge_item_id' : 'document_id';
    const { error: delError } = await this.client
      .from('knowledge_chunks')
      .delete()
      .eq(column, source.sourceId);
    if (delError) throw new Error(`Supabase chunk cleanup failed: ${delError.message}`);

    if (chunks.length === 0) return;

    const { error: insError } = await this.client.from('knowledge_chunks').insert(
      chunks.map((c) => ({
        id: c.id,
        source_type: c.sourceType,
        knowledge_item_id: c.knowledgeItemId,
        document_id: c.documentId,
        chunk_index: c.chunkIndex,
        title: c.title,
        category: c.category,
        content: c.content,
        token_estimate: c.tokenEstimate,
        verification_status: c.verificationStatus,
        is_public: c.isPublic,
        allow_public_override: c.allowPublicOverride,
        rag_enabled: c.ragEnabled,
        embedding: `[${c.embedding.join(',')}]`,
        embedding_provider: c.embeddingProvider,
        metadata: c.metadata,
      }))
    );

    if (insError) throw new Error(`Supabase chunk insert failed: ${insError.message}`);
  }

  public async updateChunksMetadataForSource(
    source: { sourceType: 'knowledge_item' | 'document'; sourceId: string },
    patch: Partial<
      Pick<
        StoredChunk,
        | 'title'
        | 'category'
        | 'verificationStatus'
        | 'isPublic'
        | 'allowPublicOverride'
        | 'ragEnabled'
      >
    >
  ): Promise<void> {
    const column =
      source.sourceType === 'knowledge_item' ? 'knowledge_item_id' : 'document_id';

    const dbPatch: Record<string, unknown> = {};
    if (patch.title !== undefined) dbPatch.title = patch.title;
    if (patch.category !== undefined) dbPatch.category = patch.category;
    if (patch.verificationStatus !== undefined) {
      dbPatch.verification_status = patch.verificationStatus;
    }
    if (patch.isPublic !== undefined) dbPatch.is_public = patch.isPublic;
    if (patch.allowPublicOverride !== undefined) {
      dbPatch.allow_public_override = patch.allowPublicOverride;
    }
    if (patch.ragEnabled !== undefined) dbPatch.rag_enabled = patch.ragEnabled;

    if (Object.keys(dbPatch).length === 0) return;

    const { error } = await this.client
      .from('knowledge_chunks')
      .update(dbPatch)
      .eq(column, source.sourceId);

    if (error) throw new Error(`Supabase chunk metadata sync failed: ${error.message}`);
  }

  public async saveBinaryFile(
    storagePath: string,
    buffer: Buffer,
    mimeType: string
  ): Promise<void> {
    const { data: buckets } = await this.client.storage.listBuckets();
    if (!buckets?.some((b) => b.name === this.bucket)) {
      await this.client.storage.createBucket(this.bucket, { public: false });
    }
    const { error } = await this.client.storage
      .from(this.bucket)
      .upload(storagePath, buffer, { contentType: mimeType, upsert: true });
    if (error) throw new Error(`Supabase Storage upload failed: ${error.message}`);
  }

  public async deleteBinaryFile(storagePath: string): Promise<void> {
    await this.client.storage.from(this.bucket).remove([storagePath]);
  }

  public async vectorSearch(params: {
    queryEmbedding: number[];
    limit: number;
    category?: KnowledgeCategory;
  }): Promise<Array<{ chunk: StoredChunk; similarity: number }>> {
    const { data, error } = await this.client.rpc('match_knowledge_chunks', {
      query_embedding: `[${params.queryEmbedding.join(',')}]`,
      match_threshold: -1,
      match_count: params.limit,
      include_private: true,
      include_unverified: true,
      filter_category: params.category ?? null,
    });

    if (error) throw new Error(`Supabase pgvector search failed: ${error.message}`);

    return (data ?? []).map((row: Record<string, unknown>) => ({
      chunk: mapChunkRow(row),
      similarity: Number(row.similarity ?? 0),
    }));
  }
}

const localFallbackStore = new LocalKnowledgeStore();
const supabasePgStore = supabaseAdmin ? new SupabaseKnowledgeStore(supabaseAdmin) : null;

export function getKnowledgeStore(): KnowledgeStore {
  return supabasePgStore ?? localFallbackStore;
}
