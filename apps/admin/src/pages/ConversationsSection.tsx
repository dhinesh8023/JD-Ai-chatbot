import { useCallback, useEffect, useState } from 'react';
import { MessageSquare, Search, Trash2 } from 'lucide-react';
import type {
  AdminConversationListItem,
  ConversationDetail,
} from '@jd-ai/shared';
import { Badge, Button, Card, ErrorBanner, LoadingSpinner } from '@jd-ai/ui';
import { adminApi, AdminApiError } from '../services/adminApi';

export interface ConversationsSectionProps {
  initialConversationId?: string | null;
}

export function ConversationsSection({
  initialConversationId = null,
}: ConversationsSectionProps) {
  const [conversations, setConversations] = useState<AdminConversationListItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId);
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listConversations(query.trim() || undefined);
      setConversations(res.conversations);
      if (!selectedId && res.conversations[0]) {
        setSelectedId(res.conversations[0].id);
      }
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to load conversations.');
    } finally {
      setLoading(false);
    }
  }, [query, selectedId]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    setDetailLoading(true);
    adminApi
      .getConversation(selectedId)
      .then((d) => setDetail(d))
      .catch(() => setDetail(null))
      .finally(() => setDetailLoading(false));
  }, [selectedId]);

  const handleDelete = async (id: string) => {
    try {
      await adminApi.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (selectedId === id) {
        setSelectedId(null);
        setDetail(null);
      }
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      <div>
        <Badge tone="purple">Conversation Oversight</Badge>
        <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
          Visitor Conversations
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-zinc-400">
          Inspect multi-turn visitor sessions, detected languages, personality modes, feedback ratings, and RAG source attributions.
        </p>
      </div>

      {error ? <ErrorBanner title="Conversations" message={error} /> : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 p-4 space-y-3">
          <div className="relative">
            <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search conversations or topics..."
              className="w-full rounded-xl border border-white/10 bg-black/45 pl-9 pr-3 py-2 text-xs sm:text-sm text-white"
            />
          </div>

          {loading ? (
            <div className="py-8 flex justify-center">
              <LoadingSpinner label="Loading threads..." />
            </div>
          ) : conversations.length === 0 ? (
            <p className="text-xs text-zinc-400 py-4 text-center">No matching conversations.</p>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {conversations.map((conv) => (
                <div
                  key={conv.id}
                  onClick={() => setSelectedId(conv.id)}
                  className={`cursor-pointer rounded-xl border p-3 transition space-y-1 ${
                    selectedId === conv.id
                      ? 'border-fuchsia-400/50 bg-fuchsia-500/15'
                      : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs sm:text-sm font-medium text-white truncate">
                      {conv.title}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDelete(conv.id);
                      }}
                      aria-label={`Delete ${conv.title}`}
                      className="text-zinc-500 hover:text-rose-400 p-0.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <Badge tone="purple">{conv.personalityMode}</Badge>
                    <Badge tone="gold">{conv.language}</Badge>
                    <span className="text-zinc-400">{conv.messageCount} msgs</span>
                  </div>
                  {conv.lastMessagePreview ? (
                    <p className="text-[11px] text-zinc-400 truncate">
                      {conv.lastMessagePreview}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-7 p-4 sm:p-5 space-y-4">
          {detailLoading ? (
            <div className="py-12 flex justify-center">
              <LoadingSpinner label="Loading transcript..." />
            </div>
          ) : !detail ? (
            <div className="py-12 text-center text-sm text-zinc-400 space-y-2">
              <MessageSquare className="h-8 w-8 mx-auto text-zinc-600" />
              <p>Select a conversation to inspect messages and RAG metadata.</p>
            </div>
          ) : (
            <>
              <div className="border-b border-white/10 pb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold text-white truncate">
                    {detail.conversation.title}
                  </h3>
                  <p className="text-[11px] text-zinc-400 font-mono truncate">
                    ID: {detail.conversation.id}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => void handleDelete(detail.conversation.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </div>

              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {detail.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-xl border p-3 text-xs sm:text-sm space-y-1.5 ${
                      msg.role === 'user'
                        ? 'border-fuchsia-500/30 bg-fuchsia-500/10'
                        : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold uppercase text-zinc-300">
                        {msg.role}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 text-zinc-400">
                        {msg.detectedLanguage ? <span>{msg.detectedLanguage}</span> : null}
                        {msg.effectiveMode ? <span>• {msg.effectiveMode}</span> : null}
                        {msg.intent ? <span>• {msg.intent}</span> : null}
                        {msg.feedback ? (
                          <span>• {msg.feedback === 'up' ? '👍' : '👎'}</span>
                        ) : null}
                      </div>
                    </div>
                    <p className="text-zinc-200 whitespace-pre-wrap">{msg.content}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
