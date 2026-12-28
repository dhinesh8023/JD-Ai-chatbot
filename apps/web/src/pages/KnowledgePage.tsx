import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Database,
  Edit3,
  Eye,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  DOCUMENT_SOURCE_CATEGORIES,
  KNOWLEDGE_CATEGORIES,
  type DocumentSourceCategory,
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
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [filterCategory, setFilterCategory] = useState<string>('');
  const [filterVerification, setFilterVerification] = useState<string>('');
  const [filterVisibility, setFilterVisibility] = useState<'all' | 'public' | 'private'>('all');
  const [searchFilter, setSearchFilter] = useState('');

  // Item Editor Form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<KnowledgeCategory>('personal_introduction');
  const [content, setContent] = useState('');
  const [summary, setSummary] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [verificationStatus, setVerificationStatus] =
    useState<VerificationStatus>('verified');
  const [isPublic, setIsPublic] = useState(true);
  const [savingItem, setSavingItem] = useState(false);

  // Preview Drawer/Panel
  const [previewTitle, setPreviewTitle] = useState<string | null>(null);
  const [previewContent, setPreviewContent] = useState<string | null>(null);
  const [previewChunks, setPreviewChunks] = useState<KnowledgeChunkRecord[]>([]);
  const [previewDoc, setPreviewDoc] = useState<KnowledgeDocument | null>(null);

  // Document Upload Form
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docSourceCategory, setDocSourceCategory] =
    useState<DocumentSourceCategory>('resume');
  const [docCategory, setDocCategory] =
    useState<KnowledgeCategory>('professional_experience');
  const [docVerification, setDocVerification] =
    useState<VerificationStatus>('verified');
  const [docPublic, setDocPublic] = useState(true);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Retrieval Tester
  const [queryText, setQueryText] = useState('');
  const [queryScope, setQueryScope] = useState<'public' | 'admin'>('public');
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
          verificationStatus: filterVerification || undefined,
          visibility: filterVisibility,
          q: searchFilter || undefined,
        }),
        knowledgeApi.listDocuments(),
      ]);
      setStats(s);
      setItems(itemList);
      setDocuments(docList);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load knowledge base.'
      );
    } finally {
      setLoading(false);
    }
  }, [filterCategory, filterVerification, filterVisibility, searchFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const resetItemForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('personal_introduction');
    setContent('');
    setSummary('');
    setTagsText('');
    setVerificationStatus('verified');
    setIsPublic(true);
  };

  const handleSaveItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSavingItem(true);
    setError(null);
    setNotice(null);

    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      if (editingId) {
        const updated = await knowledgeApi.updateItem(editingId, {
          title,
          category,
          content,
          summary: summary || null,
          tags,
          verificationStatus,
          isPublic,
        });
        setNotice(
          `Updated "${updated.title}" and re-synchronized ${updated.chunkCount} vector chunk(s).`
        );
      } else {
        const created = await knowledgeApi.createItem({
          title,
          category,
          content,
          summary: summary || null,
          tags,
          verificationStatus,
          isPublic,
        });
        setNotice(
          `Added "${created.title}" and indexed ${created.chunkCount} vector chunk(s).`
        );
      }

      resetItemForm();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save knowledge item.');
    } finally {
      setSavingItem(false);
    }
  };

  const handleEditItem = (item: KnowledgeItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setCategory(item.category);
    setContent(item.content);
    setSummary(item.summary ?? '');
    setTagsText(item.tags.join(', '));
    setVerificationStatus(item.verificationStatus);
    setIsPublic(item.isPublic);
    setSubTab('items');
  };

  const handlePreviewItem = async (id: string) => {
    setError(null);
    try {
      const details = await knowledgeApi.getItemDetails(id);
      setPreviewDoc(null);
      setPreviewTitle(details.item.title);
      setPreviewContent(details.item.content);
      setPreviewChunks(details.chunks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to preview item.');
    }
  };

  const handleToggleItemVerification = async (
    item: KnowledgeItem,
    nextStatus: VerificationStatus
  ) => {
    try {
      await knowledgeApi.updateItem(item.id, { verificationStatus: nextStatus });
      setNotice(`Marked "${item.title}" as ${nextStatus} and synced chunks.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update verification.');
    }
  };

  const handleToggleItemVisibility = async (item: KnowledgeItem) => {
    try {
      await knowledgeApi.updateItem(item.id, { isPublic: !item.isPublic });
      setNotice(
        `Updated "${item.title}" visibility to ${!item.isPublic ? 'Public' : 'Private'}.`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update visibility.');
    }
  };

  const handleDeleteItem = async (item: KnowledgeItem) => {
    try {
      await knowledgeApi.deleteItem(item.id);
      if (previewTitle === item.title) {
        setPreviewTitle(null);
      }
      setNotice(`Deleted "${item.title}" and removed obsolete vectors.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete item.');
    }
  };

  const handleUploadDocument = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    setUploadingDoc(true);
    setError(null);
    setNotice(null);

    try {
      const res = await knowledgeApi.uploadDocument({
        file: selectedFile,
        title: docTitle.trim() || selectedFile.name,
        sourceCategory: docSourceCategory,
        category: docCategory,
        verificationStatus: docVerification,
        isPublic: docPublic,
      });

      setNotice(
        `Processed "${res.document.fileName}" (${res.document.status}) -> ${res.document.chunkCount} chunks indexed.`
      );
      setPreviewDoc(res.document);
      setPreviewTitle(res.document.title);
      setPreviewContent(res.document.extractedPreview);
      setPreviewChunks(res.chunks);
      setSelectedFile(null);
      setDocTitle('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document upload failed.');
    } finally {
      setUploadingDoc(false);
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

  const handleReprocessDocument = async (doc: KnowledgeDocument) => {
    try {
      const res = await knowledgeApi.reprocessDocument(doc.id);
      setNotice(
        `Reprocessed "${res.document.title}" -> ${res.document.chunkCount} fresh vector chunks.`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reprocess document.');
    }
  };

  const handleUpdateDocumentFlags = async (
    doc: KnowledgeDocument,
    patch: Partial<{ verificationStatus: VerificationStatus; isPublic: boolean }>
  ) => {
    try {
      await knowledgeApi.updateDocument(doc.id, patch);
      setNotice(`Synchronized verification & access metadata for "${doc.title}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update document.');
    }
  };

  const handleDeleteDocument = async (doc: KnowledgeDocument) => {
    try {
      await knowledgeApi.deleteDocument(doc.id);
      if (previewDoc?.id === doc.id) {
        setPreviewDoc(null);
        setPreviewTitle(null);
      }
      setNotice(`Deleted "${doc.title}", source file, and all associated vectors.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete document.');
    }
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!queryText.trim()) return;
    setSearching(true);
    setError(null);
    try {
      const res = await knowledgeApi.search({
        query: queryText,
        scope: queryScope,
        category: queryCategory ? (queryCategory as KnowledgeCategory) : undefined,
        limit: 8,
      });
      setSearchResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Knowledge search failed.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Badge tone="magenta">Phase 2</Badge>
            <Badge tone="purple">13 Knowledge Categories</Badge>
          </div>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
            Personal Knowledge Management System
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Manage verified facts, upload documents (PDF/DOCX/TXT), track vector chunks, and enforce privacy rules.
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

      {/* Telemetry Strip */}
      {stats ? (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Card className="p-4 space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-zinc-500">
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
            <span className="text-[11px] uppercase tracking-wider text-zinc-500">
              Knowledge Items
            </span>
            <p className="font-display text-2xl font-bold text-white">
              {stats.totalItems}
            </p>
            <p className="text-[11px] text-emerald-400">
              {stats.verifiedItems} verified • {stats.privateItems} private
            </p>
          </Card>

          <Card className="p-4 space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-zinc-500">
              Verification Flags
            </span>
            <p className="text-xs font-medium text-amber-300">
              {stats.unverifiedItems} unverified
            </p>
            <p className="text-[11px] text-rose-300">
              {stats.outdatedItems} outdated • {stats.missingItems} missing
            </p>
          </Card>

          <Card className="p-4 space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-zinc-500">
              Documents
            </span>
            <p className="font-display text-2xl font-bold text-white">
              {stats.totalDocuments}
            </p>
            <p className="text-[11px] text-zinc-400">
              {stats.indexedDocuments} indexed • {stats.failedDocuments} failed
            </p>
          </Card>

          <Card className="p-4 space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-zinc-500">
              Indexed Vectors
            </span>
            <p className="font-display text-2xl font-bold text-amber-300">
              {stats.totalChunks}
            </p>
            <p className="text-[11px] text-zinc-400">Synced with edits &amp; deletes</p>
          </Card>
        </div>
      ) : null}

      {error ? (
        <ErrorBanner
          title="Knowledge Error"
          message={error}
          action={
            <Button variant="ghost" size="sm" onClick={() => setError(null)}>
              Dismiss
            </Button>
          }
        />
      ) : null}

      {notice ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs sm:text-sm text-emerald-200">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs text-emerald-300 hover:text-white"
          >
            Dismiss
          </button>
        </div>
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
          Knowledge CRUD ({items.length})
        </Button>
        <Button
          type="button"
          variant={subTab === 'documents' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => setSubTab('documents')}
        >
          <FileText className="h-3.5 w-3.5" />
          Document Pipeline ({documents.length})
        </Button>
        <Button
          type="button"
          variant={subTab === 'search' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => setSubTab('search')}
        >
          <Search className="h-3.5 w-3.5" />
          Retrieval &amp; Verification Tester
        </Button>
      </div>

      {/* TAB 1: KNOWLEDGE CRUD */}
      {subTab === 'items' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Create / Edit Form */}
          <Card className="xl:col-span-5 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-white">
                {editingId ? 'Edit Knowledge Entry' : 'Add Knowledge Entry'}
              </h3>
              {editingId ? (
                <Button type="button" variant="ghost" size="sm" onClick={resetItemForm}>
                  Cancel Edit
                </Button>
              ) : null}
            </div>

            <form onSubmit={(e) => void handleSaveItem(e)} className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Campus Lost and Found Platform"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-fuchsia-500/50 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Knowledge Category (13 Categories)
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as KnowledgeCategory)}
                  className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white focus:border-fuchsia-500/50 focus:outline-none"
                >
                  {KNOWLEDGE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Content</label>
                <textarea
                  required
                  rows={4}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Enter verified facts about Dhinesh Jayavel..."
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-fuchsia-500/50 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Verification Status
                  </label>
                  <select
                    value={verificationStatus}
                    onChange={(e) =>
                      setVerificationStatus(e.target.value as VerificationStatus)
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white focus:border-fuchsia-500/50 focus:outline-none"
                  >
                    <option value="verified">Verified</option>
                    <option value="unverified">Unverified</option>
                    <option value="outdated">Outdated</option>
                    <option value="missing">Missing</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Tags (comma separated)
                  </label>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="React, Node.js, AI"
                    className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-fuchsia-500/50 focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-200 cursor-pointer">
                <span>Publicly Accessible in Chatbot Answers</span>
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="h-4 w-4 accent-fuchsia-500"
                />
              </label>

              <Button type="submit" disabled={savingItem} className="w-full">
                <Plus className="h-4 w-4" />
                {savingItem
                  ? 'Indexing & Syncing...'
                  : editingId
                    ? 'Update & Re-index'
                    : 'Save & Index Knowledge'}
              </Button>
            </form>
          </Card>

          {/* Items List & Filters */}
          <div className="xl:col-span-7 space-y-4">
            <Card className="p-4 flex flex-wrap items-center gap-2.5">
              <div className="flex-1 min-w-[180px] relative">
                <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Search knowledge base..."
                  className="w-full rounded-xl border border-white/10 bg-black/40 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter by category"
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="rounded-xl border border-white/10 bg-[#111119] px-2.5 py-1.5 text-xs text-zinc-200"
              >
                <option value="">All 13 Categories</option>
                {KNOWLEDGE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by verification"
                value={filterVerification}
                onChange={(e) => setFilterVerification(e.target.value)}
                className="rounded-xl border border-white/10 bg-[#111119] px-2.5 py-1.5 text-xs text-zinc-200"
              >
                <option value="">All Verification</option>
                <option value="verified">Verified</option>
                <option value="unverified">Unverified</option>
                <option value="outdated">Outdated</option>
                <option value="missing">Missing</option>
              </select>

              <select
                aria-label="Filter by visibility"
                value={filterVisibility}
                onChange={(e) =>
                  setFilterVisibility(e.target.value as 'all' | 'public' | 'private')
                }
                className="rounded-xl border border-white/10 bg-[#111119] px-2.5 py-1.5 text-xs text-zinc-200"
              >
                <option value="all">All Visibility</option>
                <option value="public">Public Only</option>
                <option value="private">Private Only</option>
              </select>
            </Card>

            {loading ? (
              <Card className="p-8 flex justify-center">
                <LoadingSpinner label="Loading knowledge entries..." />
              </Card>
            ) : items.length === 0 ? (
              <EmptyState
                icon={<Database className="h-5 w-5" />}
                title="No Knowledge Entries Found"
                description="Add verified information using the form on the left across any of the 13 categories."
              />
            ) : (
              <div className="space-y-3">
                {items.map((item) => (
                  <Card key={item.id} className="p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="purple">{categoryLabel(item.category)}</Badge>
                          <Badge tone={VERIFICATION_TONE[item.verificationStatus]}>
                            {item.verificationStatus}
                          </Badge>
                          <Badge tone={item.isPublic ? 'magenta' : 'neutral'}>
                            {item.isPublic ? 'Public' : 'Private'}
                          </Badge>
                        </div>
                        <h4 className="mt-2 font-display text-base font-semibold text-white">
                          {item.title}
                        </h4>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void handlePreviewItem(item.id)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Preview
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEditItem(item)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => void handleDeleteItem(item)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <p className="text-xs text-zinc-300 leading-relaxed line-clamp-3">
                      {item.content}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] text-zinc-400">
                      <span>
                        {item.chunkCount} chunks • Updated {formatDate(item.updatedAt)}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void handleToggleItemVerification(
                              item,
                              item.verificationStatus === 'verified'
                                ? 'outdated'
                                : 'verified'
                            )
                          }
                          className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 hover:text-white transition"
                        >
                          {item.verificationStatus === 'verified'
                            ? 'Mark Outdated'
                            : 'Mark Verified'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleItemVisibility(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 hover:text-white transition"
                        >
                          {item.isPublic ? (
                            <>
                              <Lock className="h-3 w-3" /> Make Private
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3 w-3" /> Make Public
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 2: DOCUMENT UPLOAD & PIPELINE */}
      {subTab === 'documents' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <Card className="xl:col-span-5 p-5 space-y-4">
            <h3 className="font-display text-base font-semibold text-white">
              Upload &amp; Process Document
            </h3>
            <p className="text-xs text-zinc-400">
              Supports PDF, DOCX, TXT, MD, and JSON (max 10 MB). Runs extraction, cleaning, chunking, metadata assignment, and vector indexing.
            </p>

            <form onSubmit={(e) => void handleUploadDocument(e)} className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Select File</label>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md,.markdown,.json"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="w-full rounded-xl border border-dashed border-white/20 bg-black/40 px-3 py-2.5 text-xs text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-violet-600/30 file:px-3 file:py-1 file:text-xs file:text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Document Title (optional)
                </label>
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g., Dhinesh Jayavel Resume 2026"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Document Type
                  </label>
                  <select
                    value={docSourceCategory}
                    onChange={(e) =>
                      setDocSourceCategory(e.target.value as DocumentSourceCategory)
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-xs text-white"
                  >
                    {DOCUMENT_SOURCE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Knowledge Category
                  </label>
                  <select
                    value={docCategory}
                    onChange={(e) =>
                      setDocCategory(e.target.value as KnowledgeCategory)
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-xs text-white"
                  >
                    {KNOWLEDGE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Verification Status
                  </label>
                  <select
                    value={docVerification}
                    onChange={(e) =>
                      setDocVerification(e.target.value as VerificationStatus)
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-xs text-white"
                  >
                    <option value="verified">Verified</option>
                    <option value="unverified">Unverified</option>
                    <option value="outdated">Outdated</option>
                  </select>
                </div>

                <label className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-zinc-200 cursor-pointer self-end">
                  <span>Publicly Searchable</span>
                  <input
                    type="checkbox"
                    checked={docPublic}
                    onChange={(e) => setDocPublic(e.target.checked)}
                    className="h-4 w-4 accent-fuchsia-500"
                  />
                </label>
              </div>

              <Button
                type="submit"
                disabled={!selectedFile || uploadingDoc}
                className="w-full"
              >
                <Upload className="h-4 w-4" />
                {uploadingDoc
                  ? 'Running 10-Step Pipeline...'
                  : 'Upload & Process Document'}
              </Button>
            </form>
          </Card>

          <div className="xl:col-span-7 space-y-3">
            {documents.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="No Documents Uploaded Yet"
                description="Upload your resume, certificates, project documentation, or academic transcripts to test the 10-step extraction & vector indexing pipeline."
              />
            ) : (
              documents.map((doc) => (
                <Card key={doc.id} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="purple">{doc.fileType.toUpperCase()}</Badge>
                        <Badge tone={doc.status === 'indexed' ? 'emerald' : 'rose'}>
                          {doc.status}
                        </Badge>
                        <Badge tone={VERIFICATION_TONE[doc.verificationStatus]}>
                          {doc.verificationStatus}
                        </Badge>
                        <Badge tone={doc.isPublic ? 'magenta' : 'neutral'}>
                          {doc.isPublic ? 'Public' : 'Private'}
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

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void handlePreviewDocument(doc.id)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleReprocessDocument(doc)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Reprocess
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => void handleDeleteDocument(doc)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  {doc.errorMessage ? (
                    <ErrorBanner title="Pipeline Error" message={doc.errorMessage} />
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] text-zinc-400">
                    <span>Category: {categoryLabel(doc.category)}</span>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateDocumentFlags(doc, {
                            verificationStatus:
                              doc.verificationStatus === 'verified'
                                ? 'unverified'
                                : 'verified',
                          })
                        }
                        className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 hover:text-white"
                      >
                        {doc.verificationStatus === 'verified'
                          ? 'Mark Unverified'
                          : 'Mark Verified'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateDocumentFlags(doc, {
                            isPublic: !doc.isPublic,
                          })
                        }
                        className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 hover:text-white"
                      >
                        {doc.isPublic ? 'Make Private' : 'Make Public'}
                      </button>
                    </div>
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 3: RETRIEVAL & VERIFICATION TESTER */}
      {subTab === 'search' ? (
        <div className="space-y-4">
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Semantic Retrieval &amp; Verification Guardrail Tester
                </h3>
                <p className="text-xs text-zinc-400">
                  Verify that unverified, outdated, missing, and private records are blocked in Public Chatbot scope.
                </p>
              </div>
              <StatusPill
                label={
                  queryScope === 'public'
                    ? 'Public Scope (Verified + Public Only)'
                    : 'Admin Preview Scope (All Records)'
                }
                state={queryScope === 'public' ? 'ready' : 'warning'}
              />
            </div>

            <form
              onSubmit={(e) => void handleSearch(e)}
              className="grid grid-cols-1 md:grid-cols-12 gap-3"
            >
              <input
                type="text"
                required
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Ask a retrieval query (e.g., React projects, internship, secret note)..."
                className="md:col-span-6 rounded-xl border border-white/10 bg-black/40 px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
              />
              <select
                value={queryScope}
                onChange={(e) =>
                  setQueryScope(e.target.value as 'public' | 'admin')
                }
                className="md:col-span-2 rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-xs text-white"
              >
                <option value="public">Public Scope</option>
                <option value="admin">Admin Scope</option>
              </select>
              <select
                value={queryCategory}
                onChange={(e) => setQueryCategory(e.target.value)}
                className="md:col-span-2 rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-xs text-white"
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
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-zinc-300">
                  Found <strong>{searchResult.totalMatches}</strong> match(es) via{' '}
                  <span className="font-mono text-fuchsia-300">
                    {searchResult.storageBackend}
                  </span>{' '}
                  / {searchResult.embeddingProvider}
                </span>
                {searchResult.scope === 'public' ? (
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Blocked: {searchResult.blockedSummary.privateBlocked} private •{' '}
                    {searchResult.blockedSummary.unverifiedBlocked} unverified •{' '}
                    {searchResult.blockedSummary.outdatedBlocked} outdated
                  </span>
                ) : null}
              </div>

              {searchResult.matches.length === 0 ? (
                <EmptyState
                  title="No Accessible Verified Matches"
                  description="Either no chunks matched your query, or matching chunks were blocked because they are private, unverified, outdated, or missing."
                />
              ) : (
                <div className="space-y-3">
                  {searchResult.matches.map((m) => (
                    <div
                      key={m.chunk.id}
                      className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="purple">{categoryLabel(m.chunk.category)}</Badge>
                          <Badge tone={VERIFICATION_TONE[m.chunk.verificationStatus]}>
                            {m.chunk.verificationStatus}
                          </Badge>
                          <Badge tone={m.chunk.isPublic ? 'magenta' : 'neutral'}>
                            {m.chunk.isPublic ? 'Public' : 'Private'}
                          </Badge>
                        </div>
                        <span className="font-mono text-[11px] text-emerald-300">
                          score {m.combinedScore} (vec {m.similarity}, kw {m.keywordScore})
                        </span>
                      </div>
                      <h4 className="text-sm font-semibold text-white">
                        {m.chunk.title} (Chunk #{m.chunk.chunkIndex + 1})
                      </h4>
                      <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                        {m.chunk.content}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        Policy: {m.accessibilityReason}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* PREVIEW INSPECTOR PANEL (For Selected Item or Document) */}
      {previewTitle ? (
        <Card glow className="p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <Badge tone="gold">Knowledge &amp; Chunk Preview</Badge>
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
            <div>
              <p className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1.5">
                Cleaned / Saved Content Preview
              </p>
              <div className="rounded-xl border border-white/10 bg-black/40 p-3.5 text-xs text-zinc-200 whitespace-pre-wrap max-h-48 overflow-y-auto">
                {previewContent}
              </div>
            </div>
          ) : null}

          {previewDoc && previewDoc.pipelineSteps.length > 0 ? (
            <div>
              <p className="text-[11px] uppercase tracking-wider text-zinc-500 mb-2">
                10-Step Document Processing Pipeline Trace
              </p>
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
            </div>
          ) : null}

          <div>
            <p className="text-[11px] uppercase tracking-wider text-zinc-500 mb-2">
              Synchronized Vector Chunks ({previewChunks.length})
            </p>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {previewChunks.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>
                      Chunk #{c.chunkIndex + 1} • ~{c.tokenEstimate} tokens
                    </span>
                    <span className="font-mono text-fuchsia-300">
                      {c.embeddingProvider}
                    </span>
                  </div>
                  <p className="text-zinc-200 whitespace-pre-wrap">{c.content}</p>
                </div>
              ))}
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
