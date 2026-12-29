import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  FileText,
  MessageSquare,
  RefreshCw,
} from 'lucide-react';
import type { AdminOverviewStats } from '@jd-ai/shared';
import { Badge, Button, Card, ErrorBanner, LoadingSpinner } from '@jd-ai/ui';
import { adminApi, AdminApiError } from '../services/adminApi';

export interface OverviewSectionProps {
  onOpenConversation?: (conversationId: string) => void;
}

export function OverviewSection({ onOpenConversation }: OverviewSectionProps) {
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.getOverview();
      setStats(data);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to load overview stats.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading && !stats) {
    return (
      <div className="py-16 flex justify-center">
        <LoadingSpinner label="Loading live database overview..." />
      </div>
    );
  }

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="purple">Overview</Badge>
            <Badge tone="emerald">Live Store Telemetry</Badge>
          </div>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
            System &amp; Knowledge Overview
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-zinc-400">
            Real-time statistics across conversations, messages, verified knowledge, documents, and AI inference telemetry.
          </p>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </Button>
      </div>

      {error ? <ErrorBanner title="Overview" message={error} /> : null}

      {stats ? (
        <>
          {/* Primary Metric Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Card className="p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Total Conversations</span>
                <MessageSquare className="h-4 w-4 text-fuchsia-400" />
              </div>
              <p className="font-display text-2xl font-bold text-white">
                {stats.totalConversations}
              </p>
              <p className="text-[11px] text-zinc-400">
                {stats.totalMessages} messages ({stats.userMessages} user / {stats.assistantMessages} AI)
              </p>
            </Card>

            <Card className="p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Knowledge Entries</span>
                <Database className="h-4 w-4 text-violet-400" />
              </div>
              <p className="font-display text-2xl font-bold text-white">
                {stats.totalKnowledgeEntries}
              </p>
              <p className="text-[11px] text-zinc-400">
                {stats.verifiedKnowledgeEntries} verified • {stats.publicKnowledgeEntries} public • {stats.totalChunks} chunks
              </p>
            </Card>

            <Card className="p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Uploaded Documents</span>
                <FileText className="h-4 w-4 text-amber-400" />
              </div>
              <p className="font-display text-2xl font-bold text-white">
                {stats.totalUploadedDocuments}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  {stats.indexedDocuments} indexed
                </span>
                <span className="inline-flex items-center gap-1 text-rose-300">
                  <AlertTriangle className="h-3 w-3" />
                  {stats.failedDocuments} failed
                </span>
              </div>
            </Card>

            <Card className="p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>AI Usage Telemetry</span>
                <Cpu className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="font-display text-2xl font-bold text-white">
                {stats.aiUsage.totalRequests} reqs
              </p>
              <p className="text-[11px] text-zinc-400">
                {stats.aiUsage.totalTokens ?? 0} total tokens • {stats.aiUsage.failedRequests} failed
              </p>
            </Card>
          </div>

          {/* Storage & Feedback Strip */}
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="purple">Conversations: {stats.storageBackend}</Badge>
              <Badge tone="gold">Knowledge: {stats.knowledgeBackend}</Badge>
              <Badge tone="emerald">Auth: {stats.authBackend}</Badge>
            </div>
            <div className="flex items-center gap-3 text-zinc-300">
              <span>Feedback: 👍 {stats.positiveFeedback}</span>
              <span>👎 {stats.negativeFeedback}</span>
              {stats.aiUsage.lastLatencyMs !== null ? (
                <span className="font-mono text-zinc-400">
                  Last AI latency: {stats.aiUsage.lastLatencyMs}ms
                </span>
              ) : null}
            </div>
          </Card>

          {/* Recent Conversations */}
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-white">
                Recent Conversations
              </h3>
              <span className="text-xs text-zinc-400">
                Latest {stats.recentConversations.length} threads
              </span>
            </div>

            {stats.recentConversations.length === 0 ? (
              <p className="text-sm text-zinc-400 py-4">
                No conversations recorded yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {stats.recentConversations.map((conv) => (
                  <div
                    key={conv.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-white truncate">
                          {conv.title}
                        </span>
                        <Badge tone="purple">{conv.personalityMode}</Badge>
                        <Badge tone="gold">{conv.language}</Badge>
                        <span className="text-[11px] font-mono text-zinc-400">
                          {conv.messageCount} msgs
                        </span>
                      </div>
                      {conv.lastMessagePreview ? (
                        <p className="text-xs text-zinc-400 truncate">
                          {conv.lastMessagePreview}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-zinc-500">
                        {new Date(conv.updatedAt).toLocaleString()}
                      </span>
                      {onOpenConversation ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => onOpenConversation(conv.id)}
                        >
                          Inspect
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}
