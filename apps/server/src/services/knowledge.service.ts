import crypto from 'node:crypto';
import { chunkDocumentText, cleanDocumentText } from '@jd-ai/ai-core';
import type {
  DocumentSourceCategory,
  KnowledgeCategory,
  KnowledgeDocument,
  KnowledgeItem,
  KnowledgeOverviewStats,
  KnowledgeSearchMatch,
  KnowledgeSearchResponse,
  ProjectKnowledgeProfile,
  VerificationStatus,
} from '@jd-ai/shared';
import { AppError } from '../middleware/errorHandler.js';
import {
  createEmbeddingService,
  reprocessStoredDocument,
  runDocumentProcessingPipeline,
} from './document-pipeline.service.js';
import {
  getKnowledgeStore,
  type StoredChunk,
  type StoredDocumentFull,
} from './knowledge-store.js';

function stripRawDocumentFields(doc: StoredDocumentFull): KnowledgeDocument {
  const { extractedText: _e, cleanedText: _c, ...publicDoc } = doc;
  return publicDoc;
}

function stripVector(chunk: StoredChunk) {
  const { embedding: _emb, ...rest } = chunk;
  return rest;
}

function computeKeywordOverlap(query: string, text: string): number {
  const qTokens = query
    .toLowerCase()
    .split(/[^a-z0-9\u0B80-\u0BFF\u0900-\u097F]+/)
    .filter((t) => t.length >= 2);
  if (qTokens.length === 0) return 0;

  const lower = text.toLowerCase();
  let hits = 0;
  for (const tok of qTokens) {
    if (lower.includes(tok)) hits += 1;
  }
  return hits / qTokens.length;
}

function formatProjectDetailsForRag(details?: ProjectKnowledgeProfile | null): string {
  if (!details) return '';
  const lines: string[] = [];
  if (details.developmentStatus) lines.push(`Development Status: ${details.developmentStatus}`);
  if (details.githubUrl) lines.push(`GitHub Repository: ${details.githubUrl}`);
  if (details.liveUrl) lines.push(`Live Website / Deployment URL: ${details.liveUrl}`);
  if (details.screenshotsOrDemoUrl) {
    lines.push(`Screenshots & Demonstrations: ${details.screenshotsOrDemoUrl}`);
  }
  if (details.overview) lines.push(`Project Overview: ${details.overview}`);
  if (details.problemStatement) lines.push(`Problem Statement: ${details.problemStatement}`);
  if (details.mainObjective) lines.push(`Main Objective: ${details.mainObjective}`);
  if (details.realWorldUseCase) lines.push(`Real-World Use Case: ${details.realWorldUseCase}`);
  if (details.technologiesUsed && details.technologiesUsed.length > 0) {
    lines.push(`Technologies & Frameworks: ${details.technologiesUsed.join(', ')}`);
  }
  if (details.architecture) {
    lines.push(`Frontend & Backend Architecture: ${details.architecture}`);
  }
  if (details.databaseDetails) lines.push(`Database Details: ${details.databaseDetails}`);
  if (details.mainFeatures && details.mainFeatures.length > 0) {
    lines.push(`Main Features & Functionalities: ${details.mainFeatures.join('; ')}`);
  }
  if (details.individualContributions) {
    lines.push(`Individual Contributions: ${details.individualContributions}`);
  }
  if (details.challengesAndSolutions) {
    lines.push(`Challenges & Solutions: ${details.challengesAndSolutions}`);
  }
  return lines.join('\n');
}

async function syncItemChunks(item: KnowledgeItem): Promise<number> {
  const store = getKnowledgeStore();
  const embeddingService = createEmbeddingService();

  const cleaned = cleanDocumentText(
    [
      item.title,
      item.summary ?? '',
      item.content,
      formatProjectDetailsForRag(item.projectDetails),
      item.tags.join(', '),
    ]
      .filter(Boolean)
      .join('\n\n')
  );

  const textChunks = chunkDocumentText(cleaned, { maxChars: 650, overlapChars: 100 });
  if (textChunks.length === 0) {
    await store.replaceChunksForSource(
      { sourceType: 'knowledge_item', sourceId: item.id },
      []
    );
    return 0;
  }

  const embeddings = await embeddingService.embedBatch(textChunks.map((c) => c.content));
  const now = new Date().toISOString();

  const storedChunks: StoredChunk[] = textChunks.map((chunk, i) => ({
    id: crypto.randomUUID(),
    sourceType: 'knowledge_item',
    knowledgeItemId: item.id,
    documentId: null,
    chunkIndex: chunk.index,
    title: item.title,
    category: item.category,
    content: chunk.content,
    tokenEstimate: chunk.tokenEstimate,
    verificationStatus: item.verificationStatus,
    isPublic: item.isPublic,
    allowPublicOverride: item.allowPublicOverride,
    ragEnabled: item.ragEnabled,
    embeddingProvider: embeddings[i]!.provider,
    embedding: embeddings[i]!.vector,
    metadata: {
      knowledgeItemId: item.id,
      title: item.title,
      category: item.category,
      tags: item.tags,
      chunkIndex: chunk.index,
      totalChunks: textChunks.length,
    },
    createdAt: now,
    updatedAt: now,
  }));

  await store.replaceChunksForSource(
    { sourceType: 'knowledge_item', sourceId: item.id },
    storedChunks
  );

  return storedChunks.length;
}

export async function listKnowledgeItems(filters?: {
  category?: KnowledgeCategory;
  verificationStatus?: VerificationStatus;
  visibility?: 'all' | 'public' | 'private';
  q?: string;
}): Promise<KnowledgeItem[]> {
  const store = getKnowledgeStore();
  const items = await store.listItems();
  const qLower = filters?.q?.trim().toLowerCase() ?? '';

  return items.filter((item) => {
    if (filters?.category && item.category !== filters.category) return false;
    if (
      filters?.verificationStatus &&
      item.verificationStatus !== filters.verificationStatus
    ) {
      return false;
    }
    if (filters?.visibility === 'public' && !item.isPublic) return false;
    if (filters?.visibility === 'private' && item.isPublic) return false;
    if (qLower) {
      const haystack = `${item.title} ${item.summary ?? ''} ${item.content} ${item.tags.join(' ')}`.toLowerCase();
      if (!haystack.includes(qLower)) return false;
    }
    return true;
  });
}

export async function getKnowledgeItemDetails(id: string) {
  const store = getKnowledgeStore();
  const item = await store.getItem(id);
  if (!item) {
    throw new AppError(`Knowledge item "${id}" not found.`, 404, 'KNOWLEDGE_NOT_FOUND');
  }
  const chunks = await store.listChunks({ knowledgeItemId: id });
  return {
    item,
    chunks: chunks.map(stripVector),
  };
}

export async function createKnowledgeItem(input: {
  title: string;
  category: KnowledgeCategory;
  content: string;
  summary?: string | null;
  tags?: string[];
  verificationStatus?: VerificationStatus;
  isPublic?: boolean;
  allowPublicOverride?: boolean;
  ragEnabled?: boolean;
  sourceUrl?: string | null;
  projectDetails?: ProjectKnowledgeProfile | null;
}): Promise<KnowledgeItem> {
  const store = getKnowledgeStore();
  const now = new Date().toISOString();
  const verificationStatus = input.verificationStatus ?? 'unverified';

  const item: KnowledgeItem = {
    id: crypto.randomUUID(),
    title: input.title.trim(),
    category: input.category,
    content: cleanDocumentText(input.content),
    summary: input.summary?.trim() || null,
    tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean),
    verificationStatus,
    isPublic: input.isPublic ?? false,
    allowPublicOverride: input.allowPublicOverride ?? false,
    ragEnabled: input.ragEnabled ?? true,
    sourceUrl: input.sourceUrl?.trim() || null,
    projectDetails: input.projectDetails ?? null,
    chunkCount: 0,
    verifiedAt: verificationStatus === 'verified' ? now : null,
    createdAt: now,
    updatedAt: now,
  };

  await store.upsertItem(item);
  const chunkCount = await syncItemChunks(item);
  return store.upsertItem({ ...item, chunkCount });
}

export async function updateKnowledgeItem(
  id: string,
  patch: Partial<{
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
    projectDetails: ProjectKnowledgeProfile | null;
  }>
): Promise<KnowledgeItem> {
  const store = getKnowledgeStore();
  const existing = await store.getItem(id);
  if (!existing) {
    throw new AppError(`Knowledge item "${id}" not found.`, 404, 'KNOWLEDGE_NOT_FOUND');
  }

  const now = new Date().toISOString();
  const nextVerification = patch.verificationStatus ?? existing.verificationStatus;
  const contentChanged =
    (patch.content !== undefined && cleanDocumentText(patch.content) !== existing.content) ||
    (patch.title !== undefined && patch.title.trim() !== existing.title) ||
    (patch.summary !== undefined && (patch.summary?.trim() || null) !== existing.summary) ||
    patch.tags !== undefined ||
    patch.projectDetails !== undefined;

  const updated: KnowledgeItem = {
    ...existing,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    category: patch.category ?? existing.category,
    content:
      patch.content !== undefined ? cleanDocumentText(patch.content) : existing.content,
    summary:
      patch.summary !== undefined ? patch.summary?.trim() || null : existing.summary,
    tags:
      patch.tags !== undefined
        ? patch.tags.map((t) => t.trim()).filter(Boolean)
        : existing.tags,
    verificationStatus: nextVerification,
    isPublic: patch.isPublic ?? existing.isPublic,
    allowPublicOverride: patch.allowPublicOverride ?? existing.allowPublicOverride,
    ragEnabled: patch.ragEnabled ?? existing.ragEnabled,
    sourceUrl:
      patch.sourceUrl !== undefined ? patch.sourceUrl?.trim() || null : existing.sourceUrl,
    projectDetails:
      patch.projectDetails !== undefined
        ? patch.projectDetails
        : (existing.projectDetails ?? null),
    verifiedAt:
      nextVerification === 'verified'
        ? existing.verifiedAt ?? now
        : nextVerification !== existing.verificationStatus
          ? null
          : existing.verifiedAt,
    updatedAt: now,
  };

  if (contentChanged) {
    const chunkCount = await syncItemChunks(updated);
    updated.chunkCount = chunkCount;
  } else {
    await store.updateChunksMetadataForSource(
      { sourceType: 'knowledge_item', sourceId: id },
      {
        title: updated.title,
        category: updated.category,
        verificationStatus: updated.verificationStatus,
        isPublic: updated.isPublic,
        allowPublicOverride: updated.allowPublicOverride,
        ragEnabled: updated.ragEnabled,
      }
    );
  }

  return store.upsertItem(updated);
}

export async function deleteKnowledgeItem(id: string): Promise<void> {
  const store = getKnowledgeStore();
  await store.replaceChunksForSource(
    { sourceType: 'knowledge_item', sourceId: id },
    []
  );
  const deleted = await store.deleteItem(id);
  if (!deleted) {
    throw new AppError(`Knowledge item "${id}" not found.`, 404, 'KNOWLEDGE_NOT_FOUND');
  }
}

export async function uploadAndProcessDocument(params: {
  file: {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
  };
  title: string;
  sourceCategory: DocumentSourceCategory;
  category: KnowledgeCategory;
  verificationStatus: VerificationStatus;
  isPublic: boolean;
  allowPublicOverride?: boolean;
}) {
  const result = await runDocumentProcessingPipeline(params);
  return {
    document: stripRawDocumentFields(result.document),
    chunks: result.chunks.map(stripVector),
  };
}

export async function listKnowledgeDocuments(filters?: {
  sourceCategory?: DocumentSourceCategory;
  status?: string;
  q?: string;
}): Promise<KnowledgeDocument[]> {
  const store = getKnowledgeStore();
  const docs = await store.listDocuments();
  const qLower = filters?.q?.trim().toLowerCase() ?? '';

  return docs
    .filter((doc) => {
      if (filters?.sourceCategory && doc.sourceCategory !== filters.sourceCategory) {
        return false;
      }
      if (filters?.status && doc.status !== filters.status) return false;
      if (qLower) {
        const hay = `${doc.title} ${doc.fileName} ${doc.extractedPreview ?? ''}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    })
    .map(stripRawDocumentFields);
}

export async function getKnowledgeDocumentDetails(id: string) {
  const store = getKnowledgeStore();
  const doc = await store.getDocument(id);
  if (!doc) {
    throw new AppError(`Document "${id}" not found.`, 404, 'DOCUMENT_NOT_FOUND');
  }
  const chunks = await store.listChunks({ documentId: id });
  return {
    document: stripRawDocumentFields(doc),
    chunks: chunks.map(stripVector),
  };
}

export async function updateKnowledgeDocument(
  id: string,
  patch: Partial<{
    title: string;
    sourceCategory: DocumentSourceCategory;
    category: KnowledgeCategory;
    verificationStatus: VerificationStatus;
    isPublic: boolean;
    allowPublicOverride: boolean;
    ragEnabled: boolean;
  }>
): Promise<KnowledgeDocument> {
  const store = getKnowledgeStore();
  const existing = await store.getDocument(id);
  if (!existing) {
    throw new AppError(`Document "${id}" not found.`, 404, 'DOCUMENT_NOT_FOUND');
  }

  const now = new Date().toISOString();
  const updated: StoredDocumentFull = {
    ...existing,
    title: patch.title !== undefined ? patch.title.trim() : existing.title,
    sourceCategory: patch.sourceCategory ?? existing.sourceCategory,
    category: patch.category ?? existing.category,
    verificationStatus: patch.verificationStatus ?? existing.verificationStatus,
    isPublic: patch.isPublic ?? existing.isPublic,
    allowPublicOverride: patch.allowPublicOverride ?? existing.allowPublicOverride,
    ragEnabled: patch.ragEnabled ?? existing.ragEnabled,
    updatedAt: now,
  };

  await store.updateChunksMetadataForSource(
    { sourceType: 'document', sourceId: id },
    {
      title: updated.title,
      category: updated.category,
      verificationStatus: updated.verificationStatus,
      isPublic: updated.isPublic,
      allowPublicOverride: updated.allowPublicOverride,
      ragEnabled: updated.ragEnabled,
    }
  );

  const saved = await store.upsertDocument(updated);
  return stripRawDocumentFields(saved);
}

export async function reprocessKnowledgeDocument(id: string) {
  const store = getKnowledgeStore();
  const existing = await store.getDocument(id);
  if (!existing) {
    throw new AppError(`Document "${id}" not found.`, 404, 'DOCUMENT_NOT_FOUND');
  }
  const result = await reprocessStoredDocument(existing);
  return {
    document: stripRawDocumentFields(result.document),
    chunks: result.chunks.map(stripVector),
  };
}

export async function deleteKnowledgeDocument(id: string): Promise<void> {
  const store = getKnowledgeStore();
  const existing = await store.getDocument(id);
  if (!existing) {
    throw new AppError(`Document "${id}" not found.`, 404, 'DOCUMENT_NOT_FOUND');
  }
  await store.replaceChunksForSource({ sourceType: 'document', sourceId: id }, []);
  await store.deleteBinaryFile(existing.storagePath);
  await store.deleteDocument(id);
}

export async function searchKnowledge(params: {
  query: string;
  scope?: 'public' | 'admin';
  category?: KnowledgeCategory;
  limit?: number;
}): Promise<KnowledgeSearchResponse> {
  const store = getKnowledgeStore();
  const embeddingService = createEmbeddingService();
  const scope = params.scope ?? 'public';
  const limit = Math.min(20, Math.max(1, params.limit ?? 8));

  const queryEmbedding = await embeddingService.embedText(params.query);
  const rawResults = await store.vectorSearch({
    queryEmbedding: queryEmbedding.vector,
    limit: 100,
    category: params.category,
  });

  const blockedSummary = {
    unverifiedBlocked: 0,
    outdatedBlocked: 0,
    missingBlocked: 0,
    privateBlocked: 0,
  };

  const matches: KnowledgeSearchMatch[] = [];

  for (const row of rawResults) {
    const c = row.chunk;
    const isVerified = c.verificationStatus === 'verified';
    const isPubliclyAccessible = c.isPublic || c.allowPublicOverride;

    if (scope === 'public') {
      if (!c.ragEnabled) continue;
      if (!isPubliclyAccessible) {
        blockedSummary.privateBlocked += 1;
        continue;
      }
      if (!isVerified && !c.allowPublicOverride) {
        if (c.verificationStatus === 'unverified') blockedSummary.unverifiedBlocked += 1;
        else if (c.verificationStatus === 'outdated') blockedSummary.outdatedBlocked += 1;
        else if (c.verificationStatus === 'missing') blockedSummary.missingBlocked += 1;
        continue;
      }
    }

    const keywordScore = computeKeywordOverlap(
      params.query,
      `${c.title} ${c.content}`
    );
    const combinedScore = Number(
      (row.similarity * 0.65 + keywordScore * 0.35).toFixed(4)
    );

    const minSimWithoutKeyword =
      queryEmbedding.provider === 'local-deterministic-768' ? 0.38 : 0.22;
    if (keywordScore === 0 && row.similarity < minSimWithoutKeyword) {
      continue;
    }

    const accessibilityReason =
      scope === 'public'
        ? c.allowPublicOverride && (!isVerified || !c.isPublic)
          ? 'Authorized via explicit public override'
          : 'Verified & publicly accessible'
        : `Admin preview (${c.verificationStatus}, ${c.isPublic ? 'public' : 'private'})`;

    matches.push({
      chunk: stripVector(c),
      similarity: Number(row.similarity.toFixed(4)),
      keywordScore: Number(keywordScore.toFixed(4)),
      combinedScore,
      accessibilityReason,
    });
  }

  matches.sort((a, b) => b.combinedScore - a.combinedScore);
  const sliced = matches.slice(0, limit);

  return {
    query: params.query,
    scope,
    embeddingProvider: queryEmbedding.provider,
    storageBackend: store.backendName,
    totalMatches: sliced.length,
    blockedSummary,
    matches: sliced,
  };
}

export async function getKnowledgeOverviewStats(): Promise<KnowledgeOverviewStats> {
  const store = getKnowledgeStore();
  const embeddingInfo = createEmbeddingService().getActiveProviderInfo();

  const [items, docs, chunks] = await Promise.all([
    store.listItems(),
    store.listDocuments(),
    store.listChunks(),
  ]);

  return {
    storageBackend: store.backendName,
    embeddingProvider: embeddingInfo.provider,
    embeddingDimensions: embeddingInfo.dimensions,
    totalItems: items.length,
    verifiedItems: items.filter((i) => i.verificationStatus === 'verified').length,
    unverifiedItems: items.filter((i) => i.verificationStatus === 'unverified').length,
    outdatedItems: items.filter((i) => i.verificationStatus === 'outdated').length,
    missingItems: items.filter((i) => i.verificationStatus === 'missing').length,
    privateItems: items.filter((i) => !i.isPublic).length,
    totalDocuments: docs.length,
    indexedDocuments: docs.filter((d) => d.status === 'indexed').length,
    failedDocuments: docs.filter((d) => d.status === 'failed').length,
    totalChunks: chunks.length,
  };
}
