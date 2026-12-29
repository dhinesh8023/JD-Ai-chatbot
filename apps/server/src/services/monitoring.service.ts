import type { NextFunction, Request, Response } from 'express';
import { EmbeddingService, redactSensitiveText } from '@jd-ai/ai-core';
import { checkSupabaseConnectivity } from '../config/supabase.js';
import { getAIStatus, getTokenTelemetry } from './ai.service.js';
import { getConversationStore } from './conversation-store.js';
import { getKnowledgeStore } from './knowledge-store.js';
import { getRuntimeConfig } from './runtime-config.service.js';

export interface MonitoringErrorRecord {
  id: string;
  timestamp: string;
  statusCode: number;
  code: string;
  route: string;
  method: string;
  message: string;
}

export interface MonitoringSnapshot {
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
    telemetry: ReturnType<typeof getTokenTelemetry>;
    blockedAbuseRequests: number;
    flaggedInjectionAttempts: number;
    redactedOutputs: number;
  };
  embeddingCache: ReturnType<typeof EmbeddingService.getCacheStats>;
  database: {
    status: string;
    configured: boolean;
    details: string;
  };
  recentErrors: MonitoringErrorRecord[];
}

const MAX_RECENT_ERRORS = 40;

const metricsState = {
  totalRequests: 0,
  apiRequests: 0,
  clientErrors4xx: 0,
  serverErrors5xx: 0,
  totalLatencyMs: 0,
  maxLatencyMs: 0,
  blockedAbuseRequests: 0,
  flaggedInjectionAttempts: 0,
  redactedOutputs: 0,
  recentErrors: [] as MonitoringErrorRecord[],
};

let errorSeq = 0;

export function recordRequestTiming(req: Request, statusCode: number, durationMs: number): void {
  metricsState.totalRequests += 1;
  if (req.path.startsWith('/api')) {
    metricsState.apiRequests += 1;
  }
  if (statusCode >= 400 && statusCode < 500) {
    metricsState.clientErrors4xx += 1;
  } else if (statusCode >= 500) {
    metricsState.serverErrors5xx += 1;
  }
  const safeDuration = Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : 0;
  metricsState.totalLatencyMs += safeDuration;
  if (safeDuration > metricsState.maxLatencyMs) {
    metricsState.maxLatencyMs = safeDuration;
  }
}

export function recordAISecurityEvent(event: {
  abuseBlocked?: boolean;
  injectionFlagged?: boolean;
  outputRedacted?: boolean;
}): void {
  if (event.abuseBlocked) metricsState.blockedAbuseRequests += 1;
  if (event.injectionFlagged) metricsState.flaggedInjectionAttempts += 1;
  if (event.outputRedacted) metricsState.redactedOutputs += 1;
}

export function recordServerError(params: {
  statusCode: number;
  code: string;
  route: string;
  method: string;
  message: string;
}): void {
  errorSeq += 1;
  metricsState.recentErrors.unshift({
    id: `err-${Date.now()}-${errorSeq}`,
    timestamp: new Date().toISOString(),
    statusCode: params.statusCode,
    code: params.code,
    route: params.route,
    method: params.method,
    message: redactSensitiveText(params.message).slice(0, 320),
  });
  if (metricsState.recentErrors.length > MAX_RECENT_ERRORS) {
    metricsState.recentErrors.length = MAX_RECENT_ERRORS;
  }
}

export function requestMonitoringMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const start = performance.now();
  res.on('finish', () => {
    const duration = Math.round((performance.now() - start) * 100) / 100;
    recordRequestTiming(req, res.statusCode, duration);
  });
  next();
}

export function getMonitoringMetricsSummary() {
  const avgLatencyMs =
    metricsState.totalRequests > 0
      ? Math.round((metricsState.totalLatencyMs / metricsState.totalRequests) * 100) / 100
      : 0;
  const cache = EmbeddingService.getCacheStats();
  return {
    totalRequests: metricsState.totalRequests,
    serverErrors5xx: metricsState.serverErrors5xx,
    avgLatencyMs,
    embeddingCacheHits: cache.hits,
    embeddingCacheMisses: cache.misses,
    embeddingCacheSize: cache.size,
    blockedAbuseRequests: metricsState.blockedAbuseRequests,
  };
}

export async function getMonitoringSnapshot(): Promise<MonitoringSnapshot> {
  const [dbStatus] = await Promise.all([checkSupabaseConnectivity()]);
  const aiStatus = getAIStatus();
  const avgLatencyMs =
    metricsState.totalRequests > 0
      ? Math.round((metricsState.totalLatencyMs / metricsState.totalRequests) * 100) / 100
      : 0;

  return {
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    requests: {
      total: metricsState.totalRequests,
      apiRequests: metricsState.apiRequests,
      clientErrors4xx: metricsState.clientErrors4xx,
      serverErrors5xx: metricsState.serverErrors5xx,
      avgLatencyMs,
      maxLatencyMs: metricsState.maxLatencyMs,
    },
    ai: {
      configured: aiStatus.configured,
      status: aiStatus.status,
      activeProvider: aiStatus.activeProvider,
      activeModel: aiStatus.activeModel,
      telemetry: getTokenTelemetry(),
      blockedAbuseRequests: metricsState.blockedAbuseRequests,
      flaggedInjectionAttempts: metricsState.flaggedInjectionAttempts,
      redactedOutputs: metricsState.redactedOutputs,
    },
    embeddingCache: EmbeddingService.getCacheStats(),
    database: {
      status: dbStatus.status,
      configured: dbStatus.configured,
      details: dbStatus.details,
    },
    recentErrors: [...metricsState.recentErrors],
  };
}

/**
 * Produces a portable, secret-free JSON backup of knowledge items, document metadata,
 * runtime configuration, and anonymized conversation summaries.
 * Never exports password hashes, session tokens, API keys, or private visitor raw PII.
 */
export async function exportSanitizedBackupSnapshot() {
  const kStore = getKnowledgeStore();
  const convStore = getConversationStore();
  const [items, documents, config, convSnapshot] = await Promise.all([
    kStore.listItems(),
    kStore.listDocuments(),
    getRuntimeConfig(),
    convStore.getAdminSnapshot(),
  ]);

  return {
    schemaVersion: '1.0',
    exportedAt: new Date().toISOString(),
    securityNotice:
      'Credentials, password hashes, session tokens, and API secrets are strictly excluded.',
    knowledgeItems: items,
    documents: documents.map(({ extractedText: _e, cleanedText: _c, ...doc }) => doc),
    runtimeConfig: config,
    conversations: convSnapshot.conversations.map((c) => ({
      id: c.id,
      title: c.title,
      personalityMode: c.personalityMode,
      language: c.language,
      activeTopic: c.activeTopic,
      summary: c.summary,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    })),
    counts: {
      knowledgeItems: items.length,
      documents: documents.length,
      conversations: convSnapshot.conversations.length,
      messages: convSnapshot.messages.length,
    },
  };
}
