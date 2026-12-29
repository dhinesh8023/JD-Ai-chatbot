import { useEffect, useState, type FormEvent } from 'react';
import { FileUp, RefreshCw, Trash2 } from 'lucide-react';
import {
  DOCUMENT_SOURCE_CATEGORIES,
  KNOWLEDGE_CATEGORIES,
  type DocumentSourceCategory,
  type KnowledgeCategory,
  type KnowledgeDocument,
  type VerificationStatus,
} from '@jd-ai/shared';
import { Badge, Button, Card, ErrorBanner, LoadingSpinner } from '@jd-ai/ui';
import { adminApi, AdminApiError } from '../services/adminApi';

export function DocumentsSection() {
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [sourceCategory, setSourceCategory] =
    useState<DocumentSourceCategory>('resume');
  const [category, setCategory] = useState<KnowledgeCategory>('personal_introduction');
  const [verificationStatus, setVerificationStatus] =
    useState<VerificationStatus>('verified');
  const [isPublic, setIsPublic] = useState(true);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listDocuments();
      setDocuments(res.documents);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to load documents.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleUpload = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (title.trim()) formData.append('title', title.trim());
      formData.append('sourceCategory', sourceCategory);
      formData.append('category', category);
      formData.append('verificationStatus', verificationStatus);
      formData.append('isPublic', String(isPublic));

      await adminApi.uploadDocument(formData);
      setFile(null);
      setTitle('');
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Document upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleReprocess = async (id: string) => {
    try {
      await adminApi.reprocessDocument(id);
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Reprocess failed.');
    }
  };

  const handleTogglePublic = async (doc: KnowledgeDocument) => {
    try {
      await adminApi.updateDocument(doc.id, { isPublic: !doc.isPublic });
      await load();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Update failed.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await adminApi.deleteDocument(id);
      setDocuments((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6 min-w-0">
      <div>
        <Badge tone="gold">10-Step RAG Pipeline</Badge>
        <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
          Document Management
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-zinc-400">
          Upload resumes, certificates, project docs, and offer letters (PDF, DOCX, TXT, MD, JSON). Extracted text is chunked, embedded, and verified before appearing in public answers.
        </p>
      </div>

      {error ? <ErrorBanner title="Document Pipeline" message={error} /> : null}

      <Card glow className="p-4 sm:p-5 space-y-4">
        <h3 className="font-display text-base font-semibold text-white">
          Upload &amp; Index Document
        </h3>
        <form onSubmit={(e) => void handleUpload(e)} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Document File (.pdf, .docx, .txt, .md, .json)
              </label>
              <input
                type="file"
                required
                accept=".pdf,.docx,.txt,.md,.json"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="w-full text-xs text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-violet-600/30 file:px-3 file:py-1.5 file:text-xs file:text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Document Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Optional custom title"
                className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Document Type</label>
              <select
                value={sourceCategory}
                onChange={(e) =>
                  setSourceCategory(e.target.value as DocumentSourceCategory)
                }
                className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
              >
                {DOCUMENT_SOURCE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Knowledge Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as KnowledgeCategory)}
                className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
              >
                {KNOWLEDGE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Verification</label>
              <select
                value={verificationStatus}
                onChange={(e) =>
                  setVerificationStatus(e.target.value as VerificationStatus)
                }
                className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
              >
                <option value="verified">verified</option>
                <option value="unverified">unverified</option>
                <option value="outdated">outdated</option>
              </select>
            </div>

            <div className="flex items-end justify-between gap-2 pb-1">
              <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="accent-fuchsia-500"
                />
                Public RAG Access
              </label>

              <Button type="submit" size="sm" disabled={!file || uploading}>
                <FileUp className="h-4 w-4" />
                <span>{uploading ? 'Indexing...' : 'Upload'}</span>
              </Button>
            </div>
          </div>
        </form>
      </Card>

      {loading ? (
        <div className="py-10 flex justify-center">
          <LoadingSpinner label="Loading uploaded documents..." />
        </div>
      ) : (
        <div className="space-y-3">
          {documents.map((doc) => (
            <Card key={doc.id} className="p-4 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="font-display text-sm sm:text-base font-semibold text-white">
                      {doc.title}
                    </h3>
                    <Badge
                      tone={
                        doc.status === 'indexed'
                          ? 'emerald'
                          : doc.status === 'failed'
                            ? 'magenta'
                            : 'gold'
                      }
                    >
                      {doc.status}
                    </Badge>
                    <Badge tone="purple">{doc.verificationStatus}</Badge>
                    <Badge tone="gold">{doc.chunkCount} chunks</Badge>
                  </div>
                  <p className="text-xs text-zinc-400">
                    {doc.fileName} • {(doc.fileSizeBytes / 1024).toFixed(1)} KB •{' '}
                    {doc.isPublic ? 'Public' : 'Private'}
                  </p>
                  {doc.errorMessage ? (
                    <p className="text-xs text-rose-300">{doc.errorMessage}</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleTogglePublic(doc)}
                  >
                    {doc.isPublic ? 'Make Private' : 'Make Public'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleReprocess(doc.id)}
                    title="Reprocess chunks & embeddings"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => void handleDelete(doc.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
