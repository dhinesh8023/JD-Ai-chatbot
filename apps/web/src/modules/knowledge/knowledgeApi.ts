import type {
  DocumentSourceCategory,
  KnowledgeCategory,
  KnowledgeChunkRecord,
  KnowledgeDocument,
  KnowledgeItem,
  KnowledgeOverviewStats,
  KnowledgeSearchResponse,
  VerificationStatus,
} from '@jd-ai/shared';
import { apiFetch, apiUpload } from '../../services/apiClient';

export const knowledgeApi = {
  getStats(): Promise<KnowledgeOverviewStats> {
    return apiFetch<KnowledgeOverviewStats>('/api/knowledge/stats');
  },

  async listItems(params?: {
    category?: string;
    verificationStatus?: string;
    visibility?: 'all' | 'public' | 'private';
    q?: string;
  }): Promise<KnowledgeItem[]> {
    const search = new URLSearchParams();
    if (params?.category) search.set('category', params.category);
    if (params?.verificationStatus) {
      search.set('verificationStatus', params.verificationStatus);
    }
    if (params?.visibility && params.visibility !== 'all') {
      search.set('visibility', params.visibility);
    }
    if (params?.q?.trim()) search.set('q', params.q.trim());

    const qs = search.toString();
    const res = await apiFetch<{ items: KnowledgeItem[] }>(
      `/api/knowledge/items${qs ? `?${qs}` : ''}`
    );
    return res.items;
  },

  getItemDetails(id: string): Promise<{
    item: KnowledgeItem;
    chunks: KnowledgeChunkRecord[];
  }> {
    return apiFetch(`/api/knowledge/items/${id}`);
  },

  async createItem(payload: {
    title: string;
    category: KnowledgeCategory;
    content: string;
    summary?: string | null;
    tags?: string[];
    verificationStatus?: VerificationStatus;
    isPublic?: boolean;
    sourceUrl?: string | null;
  }): Promise<KnowledgeItem> {
    const res = await apiFetch<{ item: KnowledgeItem }>('/api/knowledge/items', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.item;
  },

  async updateItem(
    id: string,
    payload: Partial<{
      title: string;
      category: KnowledgeCategory;
      content: string;
      summary: string | null;
      tags: string[];
      verificationStatus: VerificationStatus;
      isPublic: boolean;
      sourceUrl: string | null;
    }>
  ): Promise<KnowledgeItem> {
    const res = await apiFetch<{ item: KnowledgeItem }>(
      `/api/knowledge/items/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
    return res.item;
  },

  deleteItem(id: string): Promise<{ deleted: boolean; id: string }> {
    return apiFetch(`/api/knowledge/items/${id}`, { method: 'DELETE' });
  },

  async listDocuments(): Promise<KnowledgeDocument[]> {
    const res = await apiFetch<{ documents: KnowledgeDocument[] }>(
      '/api/knowledge/documents'
    );
    return res.documents;
  },

  getDocumentDetails(id: string): Promise<{
    document: KnowledgeDocument;
    chunks: KnowledgeChunkRecord[];
  }> {
    return apiFetch(`/api/knowledge/documents/${id}`);
  },

  uploadDocument(params: {
    file: File;
    title: string;
    sourceCategory: DocumentSourceCategory;
    category: KnowledgeCategory;
    verificationStatus: VerificationStatus;
    isPublic: boolean;
  }): Promise<{
    document: KnowledgeDocument;
    chunks: KnowledgeChunkRecord[];
  }> {
    const fd = new FormData();
    fd.append('file', params.file);
    fd.append('title', params.title);
    fd.append('sourceCategory', params.sourceCategory);
    fd.append('category', params.category);
    fd.append('verificationStatus', params.verificationStatus);
    fd.append('isPublic', String(params.isPublic));
    return apiUpload('/api/knowledge/documents', fd);
  },

  async updateDocument(
    id: string,
    payload: Partial<{
      title: string;
      verificationStatus: VerificationStatus;
      isPublic: boolean;
      ragEnabled: boolean;
    }>
  ): Promise<KnowledgeDocument> {
    const res = await apiFetch<{ document: KnowledgeDocument }>(
      `/api/knowledge/documents/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    return res.document;
  },

  reprocessDocument(id: string): Promise<{
    document: KnowledgeDocument;
    chunks: KnowledgeChunkRecord[];
  }> {
    return apiFetch(`/api/knowledge/documents/${id}/reprocess`, {
      method: 'POST',
    });
  },

  deleteDocument(id: string): Promise<{ deleted: boolean; id: string }> {
    return apiFetch(`/api/knowledge/documents/${id}`, { method: 'DELETE' });
  },

  search(payload: {
    query: string;
    scope: 'public' | 'admin';
    category?: KnowledgeCategory;
    limit?: number;
  }): Promise<KnowledgeSearchResponse> {
    return apiFetch('/api/knowledge/search', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
