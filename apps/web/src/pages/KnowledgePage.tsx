import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Database,
  Eye,
  FileText,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  KNOWLEDGE_CATEGORIES,
  type KnowledgeCategory,
  type KnowledgeChunkRecord,
  type KnowledgeDocument,
  type KnowledgeItem,
  type KnowledgeOverviewStats,
  type KnowledgeSearchResponse,
  type VerificationStatus,
} from '@jd-ai/shared';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
  StatusPill,
} from '@jd-ai/ui';
import { knowledgeApi } from '../modules/knowledge/knowledgeApi';

type SubTab = 'items' | 'documents' | 'search';

const VERIFICATION_TONE: Record<
  VerificationStatus,
  'emerald' | 'gold' | 'rose' | 'neutral'
> = {
  verified: 'emerald',
  unverified: 'gold',
  outdated: 'rose',
  missing: 'neutral',
};

function categoryLabel(id: KnowledgeCategory): string {
  return KNOWLEDGE_CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function KnowledgePage() {
  const [subTab, setSubTab] = useState<SubTab>('items');
  const [stats, setStats] = useState<KnowledgeOverviewStats | null>(null);
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filterCategory, setFilterCategory] = useState<string>('');
  const [searchFilter, setSearchFilter] = useState('');

  const [previewTitle, setPreviewTitle] = useState<string | null>(null);
  const [previewContent, setPreviewContent] = useState<string | null>(null);
  const [previewChunks, setPreviewChunks] = useState<KnowledgeChunkRecord[]>([]);
  const [previewDoc, setPreviewDoc] = useState<KnowledgeDocument | null>(null);

  const [queryText, setQueryText] = useState('');
  const [queryCategory, setQueryCategory] = useState<string>('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<KnowledgeSearchResponse | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, itemList, docList] = await Promise.all([
        knowledgeApi.getStats(),
        knowledgeApi.listItems({
          category: filterCategory || undefined,
          verificationStatus: 'verified',
          visibility: 'public',
          q: searchFilter || undefined,
        }),
        knowledgeApi.listDocuments(),
      ]);
      setStats(s);
      setItems(itemList);
      setDocuments(docList);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load verified knowledge base.'
      );
    } finally {
      setLoading(false);
    }
  }, [filterCategory, searchFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handlePreviewItem = async (id: string) => {
    try {
      const res = await knowledgeApi.getItemDetails(id);
      setPreviewDoc(null);
      setPreviewTitle(res.item.title);
      setPreviewContent(res.item.content);
      setPreviewChunks(res.chunks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load item details.');
    }
  };

  const handlePreviewDocument = async (id: string) => {
    try {
      const res = await knowledgeApi.getDocumentDetails(id);
      setPreviewDoc(res.document);
      setPreviewTitle(res.document.title);
      setPreviewContent(res.document.extractedPreview);
      setPreviewChunks(res.chunks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load document details.');
    }
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!queryText.trim()) return;
    setSearching(true);
    setError(null);
    try {
      const res = await knowledgeApi.search({
        query: queryText.trim(),
        scope: 'public',
        category: queryCategory ? (queryCategory as KnowledgeCategory) : undefined,
        limit: 8,
      });
      setSearchResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Semantic search failed.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="emerald">Verified Public Scope</Badge>
            <Badge tone="purple">13 Knowledge Categories</Badge>
            <Badge tone="gold">Read-Only Explorer</Badge>
          </div>
          <h2 className="mt-2 font-display text-xl sm:text-3xl font-bold text-white">
            Verified Personal Knowledge Base
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-zinc-400">
            Explore public, verified identity facts and vectorized sources powering JD-AI. Private records and admin editing are protected inside the Admin Control Center.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void loadAll()}
          disabled={loading}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Security Notice Banner */}
      <Card className="p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 border-emerald-500/20 bg-emerald-950/15">
        <div className="flex items-center gap-2.5 text-xs text-zinc-200">
          <Lock className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>
            Public read-only view: edits, document uploads, and private/unverified records require administrator authentication.
          </span>
        </div>
        <Badge tone="neutral">Admin Console: :5174</Badge>
      </Card>

      {/* Telemetry Strip */}
      {stats ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Card className="p-4 space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-zinc-400">
              Vector Store
            </span>
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-fuchsia-400" />
              <span className="text-xs font-semibold text-white">
                {stats.storageBackend}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">
              {stats.embeddingProvider} ({stats.embeddingDimensions}d)
            </p>
          </Card>

          <Card className="p-4 space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-zinc-400">
              Verified Entries
            </span>
            <p className="font-display text-2xl font-bold text-white">
              {items.length}
            </p>
            <p className="text-[11px] text-emerald-400">Publicly accessible</p>
          </Card>

          <Card className="p-4 space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-zinc-400">
              Public Documents
            </span>
            <p className="font-display text-2xl font-bold text-white">
              {documents.length}
            </p>
            <p className="text-[11px] text-zinc-400">
              {stats.indexedDocuments} indexed total
            </p>
          </Card>

          <Card className="p-4 space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-zinc-400">
              Indexed Vectors
            </span>
            <p className="font-display text-2xl font-bold text-amber-300">
              {stats.totalChunks}
            </p>
            <p className="text-[11px] text-zinc-400">Verified semantic search</p>
          </Card>
        </div>
      ) : null}

      {error ? (
        <ErrorBanner
          title="Knowledge Explorer"
          message={error}
          action={
            <Button variant="ghost" size="sm" onClick={() => setError(null)}>
              Dismiss
            </Button>
          }
        />
      ) : null}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        <Button
          type="button"
          variant={subTab === 'items' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => setSubTab('items')}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Verified Items ({items.length})
        </Button>
        <Button
          type="button"
          variant={subTab === 'documents' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => setSubTab('documents')}
        >
          <FileText className="h-3.5 w-3.5" />
          Public Documents ({documents.length})
        </Button>
        <Button
          type="button"
          variant={subTab === 'search' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => setSubTab('search')}
        >
          <Search className="h-3.5 w-3.5" />
          Semantic Retrieval Tester
        </Button>
      </div>

      {/* TAB 1: VERIFIED PUBLIC ITEMS */}
      {subTab === 'items' ? (
        <div className="space-y-4">
          <Card className="p-4 flex flex-wrap items-center gap-2.5">
            <div className="flex-1 min-w-[180px] relative">
              <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search public knowledge base"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Search verified knowledge..."
                className="w-full min-h-[38px] rounded-xl border border-white/10 bg-black/40 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="min-h-[38px] rounded-xl border border-white/10 bg-[#111119] px-3 py-1.5 text-xs text-zinc-200"
            >
              <option value="">All 13 Categories</option>
              {KNOWLEDGE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </Card>

          {loading ? (
            <Card className="p-8 flex justify-center">
              <LoadingSpinner label="Loading verified entries..." />
            </Card>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Database className="h-5 w-5" />}
              title="No Verified Public Entries Found"
              description="Try clearing the category or search filter."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {items.map((item) => (
                <Card key={item.id} className="p-4 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="purple">{categoryLabel(item.category)}</Badge>
                        <Badge tone={VERIFICATION_TONE[item.verificationStatus]}>
                          {item.verificationStatus}
                        </Badge>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void handlePreviewItem(item.id)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect
                      </Button>
                    </div>
                    <h4 className="font-display text-base font-semibold text-white">
                      {item.title}
                    </h4>
                    <p className="text-xs text-zinc-300 leading-relaxed line-clamp-3">
                      {item.content}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] text-zinc-400">
                    <span>
                      {item.chunkCount} chunks • {formatDate(item.updatedAt)}
                    </span>
                    <Badge tone="magenta">Public</Badge>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB 2: PUBLIC DOCUMENTS */}
      {subTab === 'documents' ? (
        <div className="space-y-3">
          {documents.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No Publicly Shared Documents"
              description="Verified public documents uploaded from the Admin Control Center appear here."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {documents.map((doc) => (
                <Card key={doc.id} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="purple">{doc.fileType.toUpperCase()}</Badge>
                        <Badge tone={doc.status === 'indexed' ? 'emerald' : 'rose'}>
                          {doc.status}
                        </Badge>
                      </div>
                      <h4 className="mt-2 font-display text-base font-semibold text-white">
                        {doc.title}
                      </h4>
                      <p className="text-xs text-zinc-400">
                        {doc.fileName} • {Math.max(1, Math.round(doc.fileSizeBytes / 1024))} KB •{' '}
                        {doc.chunkCount} chunks
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => void handlePreviewDocument(doc.id)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Inspect
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB 3: PUBLIC SEMANTIC RETRIEVAL TESTER */}
      {subTab === 'search' ? (
        <div className="space-y-4">
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Public RAG Retrieval Explorer
                </h3>
                <p className="text-xs text-zinc-400">
                  Query verified public chunks exactly as JD-AI retrieves context for visitor questions.
                </p>
              </div>
              <StatusPill label="Public Scope (Verified + Public Only)" state="ready" />
            </div>

            <form
              onSubmit={(e) => void handleSearch(e)}
              className="grid grid-cols-1 md:grid-cols-12 gap-3"
            >
              <input
                type="text"
                required
                aria-label="Semantic search query"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Search projects, technologies, portfolios, or background..."
                className="md:col-span-7 min-h-[42px] rounded-xl border border-white/10 bg-black/40 px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
              />
              <select
                aria-label="Search category filter"
                value={queryCategory}
                onChange={(e) => setQueryCategory(e.target.value)}
                className="md:col-span-3 min-h-[42px] rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-xs text-white"
              >
                <option value="">All Categories</option>
                {KNOWLEDGE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <Button type="submit" disabled={searching} className="md:col-span-2">
                <Search className="h-3.5 w-3.5" />
                {searching ? 'Searching...' : 'Search'}
              </Button>
            </form>
          </Card>

          {searchResult ? (
            <Card className="p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-zinc-300">
                  Found <strong>{searchResult.totalMatches}</strong> verified match(es) via{' '}
                  <span className="font-mono text-fuchsia-300">
                    {searchResult.storageBackend}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Private &amp; unverified items excluded
                </span>
              </div>

              {searchResult.matches.length === 0 ? (
                <EmptyState
                  title="No Matching Verified Records"
                  description="No public verified chunks matched that query."
                />
              ) : (
                <div className="space-y-3">
                  {searchResult.matches.map((m) => (
                    <div
                      key={m.chunk.id}
                      className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge tone="purple">{categoryLabel(m.chunk.category)}</Badge>
                        <span className="font-mono text-[11px] text-emerald-300">
                          score {m.combinedScore} (vec {m.similarity})
                        </span>
                      </div>
                      <h4 className="text-sm font-semibold text-white">
                        {m.chunk.title} (Chunk #{m.chunk.chunkIndex + 1})
                      </h4>
                      <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                        {m.chunk.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* PREVIEW INSPECTOR */}
      {previewTitle ? (
        <Card glow className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <Badge tone="gold">Verified Vector Preview</Badge>
              <h3 className="mt-1 font-display text-lg font-semibold text-white">
                {previewTitle}
              </h3>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setPreviewTitle(null);
                setPreviewDoc(null);
              }}
            >
              Close Preview
            </Button>
          </div>

          {previewContent ? (
            <div className="rounded-xl border border-white/10 bg-black/40 p-3.5 text-xs text-zinc-200 whitespace-pre-wrap max-h-52 overflow-y-auto">
              {previewContent}
            </div>
          ) : null}

          {previewDoc && previewDoc.pipelineSteps.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {previewDoc.pipelineSteps.map((st, idx) => (
                <div
                  key={`${st.step}-${idx}`}
                  className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-white">{st.step}</span>
                    <Badge tone={st.status === 'completed' ? 'emerald' : 'rose'}>
                      {st.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-400">{st.detail}</p>
                </div>
              ))}
            </div>
          ) : null}

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {previewChunks.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span>Chunk #{c.chunkIndex + 1}</span>
                  <span className="font-mono text-fuchsia-300">{c.embeddingProvider}</span>
                </div>
                <p className="text-zinc-200 whitespace-pre-wrap">{c.content}</p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
