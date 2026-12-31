import type {
  AdminAnalyticsData,
  AdminAuditEntry,
  AdminAuthLoginRequest,
  AdminAuthResponse,
  AdminConversationListItem,
  AdminOverviewStats,
  AdminPlaygroundRequest,
  AdminPlaygroundResponse,
  AdminSessionInfo,
  AdminSystemConfig,
  AdminSystemConfigUpdate,
  AdminUser,
  ConversationDetail,
  KnowledgeCategory,
  KnowledgeDocument,
  KnowledgeItem,
  ProjectKnowledgeProfile,
  VerificationStatus,
} from '@jd-ai/shared';

const TOKEN_STORAGE_KEY = 'jd_ai_admin_token';

const RAW_BASE = (import.meta.env.VITE_ADMIN_API_URL as string | undefined) ?? '';
const API_BASE =
  typeof window !== 'undefined' &&
  window.location.port === '5174' &&
  RAW_BASE.includes('localhost:5000')
    ? ''
    : RAW_BASE.replace(/\/$/, '');

export function getStoredAdminToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAdminToken(token: string | null): void {
  try {
    if (token) sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    else sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage failures
  }
}

export class AdminApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode: number, code = 'ADMIN_API_ERROR') {
    super(message);
    this.name = 'AdminApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

async function adminFetch<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const token = getStoredAdminToken();
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  const data = (await res.json().catch(() => null)) as
    | { error?: { message?: string; code?: string } }
    | null;

  if (!res.ok) {
    if (res.status === 401 && path !== '/api/admin/auth/login') {
      setStoredAdminToken(null);
      unauthorizedHandler?.();
    }
    throw new AdminApiError(
      data?.error?.message ?? `Request failed (${res.status})`,
      res.status,
      data?.error?.code ?? 'HTTP_ERROR'
    );
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (
    res.status !== 204 &&
    (!contentType.includes('application/json') || data === null || typeof data !== 'object')
  ) {
    throw new AdminApiError(
      'Admin API is not connected (received non-JSON response). Configure VITE_ADMIN_API_URL for production.',
      res.status || 503,
      'API_UNAVAILABLE'
    );
  }

  return data as T;
}

export const adminApi = {
  login: async (payload: AdminAuthLoginRequest): Promise<AdminAuthResponse> => {
    const res = await adminFetch<AdminAuthResponse>('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.sessionToken) {
      setStoredAdminToken(res.sessionToken);
    }
    return res;
  },

  me: () =>
    adminFetch<{
      authenticated: boolean;
      admin: AdminUser;
      sessionId: string;
      authBackend: string;
    }>('/api/admin/auth/me'),

  logout: async () => {
    try {
      await adminFetch<{ loggedOut: boolean }>('/api/admin/auth/logout', {
        method: 'POST',
      });
    } finally {
      setStoredAdminToken(null);
    }
  },

  getOverview: () => adminFetch<AdminOverviewStats>('/api/admin/overview'),

  getAnalytics: () => adminFetch<AdminAnalyticsData>('/api/admin/analytics'),

  getConfig: () => adminFetch<AdminSystemConfig>('/api/admin/config'),

  updateConfig: (patch: AdminSystemConfigUpdate) =>
    adminFetch<AdminSystemConfig>('/api/admin/config', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  listKnowledgeItems: (params?: { category?: KnowledgeCategory; q?: string }) => {
    const qs = new URLSearchParams();
    if (params?.category) qs.set('category', params.category);
    if (params?.q) qs.set('q', params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return adminFetch<{ items: KnowledgeItem[] }>(`/api/admin/knowledge/items${suffix}`);
  },

  createKnowledgeItem: (payload: {
    title: string;
    category: KnowledgeCategory;
    content: string;
    summary?: string | null;
    tags?: string[];
    verificationStatus: VerificationStatus;
    isPublic: boolean;
    allowPublicOverride?: boolean;
    ragEnabled?: boolean;
    sourceUrl?: string | null;
    projectDetails?: ProjectKnowledgeProfile | null;
  }) =>
    adminFetch<{ item: KnowledgeItem }>('/api/admin/knowledge/items', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateKnowledgeItem: (id: string, payload: Partial<KnowledgeItem>) =>
    adminFetch<{ item: KnowledgeItem }>(`/api/admin/knowledge/items/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteKnowledgeItem: (id: string) =>
    adminFetch<{ deleted: boolean; id: string }>(`/api/admin/knowledge/items/${id}`, {
      method: 'DELETE',
    }),

  listDocuments: () =>
    adminFetch<{ documents: KnowledgeDocument[] }>('/api/admin/knowledge/documents'),

  uploadDocument: (formData: FormData) =>
    adminFetch<{ document: KnowledgeDocument }>('/api/admin/knowledge/documents', {
      method: 'POST',
      body: formData,
    }),

  updateDocument: (
    id: string,
    payload: Partial<
      Pick<
        KnowledgeDocument,
        'title' | 'category' | 'verificationStatus' | 'isPublic' | 'ragEnabled'
      >
    >
  ) =>
    adminFetch<{ document: KnowledgeDocument }>(`/api/admin/knowledge/documents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  reprocessDocument: (id: string) =>
    adminFetch<{ document: KnowledgeDocument }>(
      `/api/admin/knowledge/documents/${id}/reprocess`,
      { method: 'POST' }
    ),

  deleteDocument: (id: string) =>
    adminFetch<{ deleted: boolean; id: string }>(
      `/api/admin/knowledge/documents/${id}`,
      { method: 'DELETE' }
    ),

  uploadAvatarPhoto: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return adminFetch<{ realPhotoUrl: string | null; config: AdminSystemConfig }>(
      '/api/admin/avatar/photo',
      {
        method: 'POST',
        body: formData,
      }
    );
  },

  clearAvatarPhoto: () =>
    adminFetch<{ realPhotoUrl: null; config: AdminSystemConfig }>(
      '/api/admin/avatar/photo',
      { method: 'DELETE' }
    ),

  listConversations: (q?: string) =>
    adminFetch<{ conversations: AdminConversationListItem[] }>(
      `/api/admin/conversations${q ? `?q=${encodeURIComponent(q)}` : ''}`
    ),

  getConversation: (id: string) =>
    adminFetch<ConversationDetail>(`/api/admin/conversations/${id}`),

  deleteConversation: (id: string) =>
    adminFetch<{ deleted: boolean; id: string }>(`/api/admin/conversations/${id}`, {
      method: 'DELETE',
    }),

  runPlayground: (payload: AdminPlaygroundRequest) =>
    adminFetch<AdminPlaygroundResponse>('/api/admin/playground', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listSessions: () =>
    adminFetch<{ sessions: AdminSessionInfo[] }>('/api/admin/auth/sessions'),

  revokeSession: (id: string) =>
    adminFetch<{ revoked: boolean; sessionId: string }>(
      `/api/admin/auth/sessions/${id}`,
      { method: 'DELETE' }
    ),

  changePassword: (currentPassword: string, newPassword: string) =>
    adminFetch<{ updated: boolean }>('/api/admin/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  listAuditLogs: (limit = 40) =>
    adminFetch<{ logs: AdminAuditEntry[] }>(
      `/api/admin/security/audit-logs?limit=${limit}`
    ),

  getMonitoring: () =>
    adminFetch<{
      timestamp: string;
      uptimeSeconds: number;
      requests: {
        total: number;
        apiRequests: number;
        clientErrors4xx: number;
        serverErrors5xx: number;
        avgLatencyMs: number;
        maxLatencyMs: number;
      };
      ai: {
        configured: boolean;
        status: string;
        activeProvider: string | null;
        activeModel: string | null;
        blockedAbuseRequests: number;
        flaggedInjectionAttempts: number;
        redactedOutputs: number;
      };
      embeddingCache: {
        size: number;
        maxEntries: number;
        ttlMs: number;
        hits: number;
        misses: number;
      };
      database: {
        status: string;
        configured: boolean;
        details: string;
      };
      recentErrors: Array<{
        id: string;
        timestamp: string;
        statusCode: number;
        code: string;
        route: string;
        method: string;
        message: string;
      }>;
    }>('/api/admin/monitoring'),

  exportBackup: () =>
    adminFetch<{
      schemaVersion: string;
      exportedAt: string;
      securityNotice: string;
      counts: {
        knowledgeItems: number;
        documents: number;
        conversations: number;
        messages: number;
      };
      [key: string]: unknown;
    }>('/api/admin/backup/export'),

  validateAI: (probeLive = true) =>
    adminFetch<{
      provider: string;
      configured: boolean;
      activeModel: string;
      modelSupported: boolean;
      supportedModels: string[];
      streamingSupported: boolean;
      liveCheck?: { ok: boolean; latencyMs: number; message: string };
    }>('/api/admin/ai/validate', {
      method: 'POST',
      body: JSON.stringify({ probeLive }),
    }),
};
