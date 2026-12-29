import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import {
  KNOWLEDGE_CATEGORIES,
  type KnowledgeCategory,
  type KnowledgeItem,
  type ProjectKnowledgeProfile,
  type VerificationStatus,
} from '@jd-ai/shared';
import { Badge, Button, Card, ErrorBanner, LoadingSpinner } from '@jd-ai/ui';
import { adminApi, AdminApiError } from '../services/adminApi';

export interface KnowledgeCrudSectionProps {
  title: string;
  description: string;
  badgeLabel: string;
  categories: KnowledgeCategory[];
}

export function KnowledgeCrudSection({
  title,
  description,
  badgeLabel,
  categories,
}: KnowledgeCrudSectionProps) {
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCat, setFilterCat] = useState<string>('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<KnowledgeCategory>(categories[0]!);
  const [formContent, setFormContent] = useState('');
  const [formSummary, setFormSummary] = useState('');
  const [formTags, setFormTags] = useState('');
  const [formVerification, setFormVerification] =
    useState<VerificationStatus>('verified');
  const [formPublic, setFormPublic] = useState(true);
  const [formRagEnabled, setFormRagEnabled] = useState(true);
  const [projectDraft, setProjectDraft] = useState<ProjectKnowledgeProfile>({});

  const categoryLabels = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of KNOWLEDGE_CATEGORIES) map.set(c.id, c.label);
    return map;
  }, []);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listKnowledgeItems({
        q: searchQuery.trim() || undefined,
      });
      setItems(res.items);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to load entries.');
    } finally {
      setLoading(false);
    }
  }, [searchQuery]);

  useEffect(() => {
    setFilterCat('all');
    setFormCategory(categories[0]!);
    setShowForm(false);
    setEditingId(null);
    void loadItems();
  }, [categories, loadItems]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (!categories.includes(item.category)) return false;
      if (filterCat !== 'all' && item.category !== filterCat) return false;
      return true;
    });
  }, [categories, filterCat, items]);

  const openNewForm = () => {
    setEditingId(null);
    setFormTitle('');
    setFormCategory(categories[0]!);
    setFormContent('');
    setFormSummary('');
    setFormTags('');
    setFormVerification('verified');
    setFormPublic(true);
    setFormRagEnabled(true);
    setProjectDraft({});
    setShowForm(true);
  };

  const openEditForm = (item: KnowledgeItem) => {
    setEditingId(item.id);
    setFormTitle(item.title);
    setFormCategory(item.category);
    setFormContent(item.content);
    setFormSummary(item.summary ?? '');
    setFormTags(item.tags.join(', '));
    setFormVerification(item.verificationStatus);
    setFormPublic(item.isPublic);
    setFormRagEnabled(item.ragEnabled);
    setProjectDraft(item.projectDetails ?? {});
    setShowForm(true);
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!formTitle.trim() || !formContent.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const tags = formTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const cleanedProjectDetails =
        formCategory === 'projects'
          ? {
              ...projectDraft,
              technologiesUsed: projectDraft.technologiesUsed?.filter(Boolean),
              mainFeatures: projectDraft.mainFeatures?.filter(Boolean),
            }
          : null;

      if (editingId) {
        await adminApi.updateKnowledgeItem(editingId, {
          title: formTitle.trim(),
          category: formCategory,
          content: formContent.trim(),
          summary: formSummary.trim() || null,
          tags,
          verificationStatus: formVerification,
          isPublic: formPublic,
          ragEnabled: formRagEnabled,
          projectDetails: cleanedProjectDetails,
        });
      } else {
        await adminApi.createKnowledgeItem({
          title: formTitle.trim(),
          category: formCategory,
          content: formContent.trim(),
          summary: formSummary.trim() || null,
          tags,
          verificationStatus: formVerification,
          isPublic: formPublic,
          ragEnabled: formRagEnabled,
          projectDetails: cleanedProjectDetails,
        });
      }
      setShowForm(false);
      setEditingId(null);
      await loadItems();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to save entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await adminApi.deleteKnowledgeItem(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Delete failed.');
    }
  };

  const handleVerifyToggle = async (item: KnowledgeItem) => {
    try {
      const nextStatus: VerificationStatus =
        item.verificationStatus === 'verified' ? 'unverified' : 'verified';
      const res = await adminApi.updateKnowledgeItem(item.id, {
        verificationStatus: nextStatus,
      });
      setItems((prev) => prev.map((it) => (it.id === item.id ? res.item : it)));
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Update failed.');
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge tone="purple">{badgeLabel}</Badge>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
            {title}
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-zinc-400">{description}</p>
        </div>
        <Button type="button" size="sm" onClick={openNewForm}>
          <Plus className="h-4 w-4" />
          <span>Add Entry</span>
        </Button>
      </div>

      {error ? <ErrorBanner title="Knowledge CRUD" message={error} /> : null}

      {/* Search & Filter */}
      <Card className="p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search knowledge entries..."
            className="w-full rounded-xl border border-white/10 bg-black/40 pl-9 pr-3 py-2 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:border-fuchsia-500 focus:outline-none"
          />
        </div>

        {categories.length > 1 ? (
          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-xs sm:text-sm text-white"
          >
            <option value="all">All Section Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {categoryLabels.get(cat) ?? cat}
              </option>
            ))}
          </select>
        ) : null}
      </Card>

      {/* Add / Edit Form */}
      {showForm ? (
        <Card glow className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-white">
              {editingId ? 'Edit Knowledge Entry' : 'New Knowledge Entry'}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              aria-label="Close form"
              className="text-zinc-400 hover:text-white p-1"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Entry title"
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white focus:border-fuchsia-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Category</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as KnowledgeCategory)}
                  className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {categoryLabels.get(cat) ?? cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Verified Facts &amp; Content (indexed into RAG vectors automatically)
              </label>
              <textarea
                rows={4}
                required
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                placeholder="Write verified details about Dhinesh Jayavel..."
                className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white focus:border-fuchsia-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Verification</label>
                <select
                  value={formVerification}
                  onChange={(e) =>
                    setFormVerification(e.target.value as VerificationStatus)
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
                >
                  <option value="verified">verified</option>
                  <option value="unverified">unverified</option>
                  <option value="outdated">outdated</option>
                  <option value="missing">missing</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Tags (comma separated)
                </label>
                <input
                  type="text"
                  value={formTags}
                  onChange={(e) => setFormTags(e.target.value)}
                  placeholder="react, nodejs, project"
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-5 text-xs text-zinc-200">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formPublic}
                    onChange={(e) => setFormPublic(e.target.checked)}
                    className="accent-fuchsia-500"
                  />
                  Public
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formRagEnabled}
                    onChange={(e) => setFormRagEnabled(e.target.checked)}
                    className="accent-fuchsia-500"
                  />
                  RAG Indexed
                </label>
              </div>
            </div>

            {formCategory === 'projects' ? (
              <details className="rounded-xl border border-white/10 bg-black/30 p-3.5 text-xs space-y-3">
                <summary className="cursor-pointer font-semibold text-fuchsia-300">
                  Structured Project Documentation Fields (Optional — Expand to Add Detailed Project Specs Later)
                </summary>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <input
                    type="text"
                    value={projectDraft.githubUrl ?? ''}
                    onChange={(e) => setProjectDraft({ ...projectDraft, githubUrl: e.target.value })}
                    placeholder="GitHub Repository URL"
                    className="rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={projectDraft.liveUrl ?? ''}
                    onChange={(e) => setProjectDraft({ ...projectDraft, liveUrl: e.target.value })}
                    placeholder="Live Deployment URL"
                    className="rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={projectDraft.problemStatement ?? ''}
                    onChange={(e) =>
                      setProjectDraft({ ...projectDraft, problemStatement: e.target.value })
                    }
                    placeholder="Problem Statement"
                    className="rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={projectDraft.mainObjective ?? ''}
                    onChange={(e) =>
                      setProjectDraft({ ...projectDraft, mainObjective: e.target.value })
                    }
                    placeholder="Main Objective & Real-World Use Case"
                    className="rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={projectDraft.technologiesUsed?.join(', ') ?? ''}
                    onChange={(e) =>
                      setProjectDraft({
                        ...projectDraft,
                        technologiesUsed: e.target.value.split(',').map((s) => s.trim()),
                      })
                    }
                    placeholder="Technologies & Frameworks (comma separated)"
                    className="rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={projectDraft.databaseDetails ?? ''}
                    onChange={(e) =>
                      setProjectDraft({ ...projectDraft, databaseDetails: e.target.value })
                    }
                    placeholder="Database Details"
                    className="rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={projectDraft.architecture ?? ''}
                    onChange={(e) =>
                      setProjectDraft({ ...projectDraft, architecture: e.target.value })
                    }
                    placeholder="Frontend & Backend Architecture"
                    className="rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={projectDraft.individualContributions ?? ''}
                    onChange={(e) =>
                      setProjectDraft({
                        ...projectDraft,
                        individualContributions: e.target.value,
                      })
                    }
                    placeholder="Individual Contributions"
                    className="rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={projectDraft.challengesAndSolutions ?? ''}
                    onChange={(e) =>
                      setProjectDraft({
                        ...projectDraft,
                        challengesAndSolutions: e.target.value,
                      })
                    }
                    placeholder="Challenges & Solutions"
                    className="rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white"
                  />
                  <select
                    value={projectDraft.developmentStatus ?? 'pending_details'}
                    onChange={(e) =>
                      setProjectDraft({
                        ...projectDraft,
                        developmentStatus: e.target.value as ProjectKnowledgeProfile['developmentStatus'],
                      })
                    }
                    className="rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-xs text-white"
                  >
                    <option value="pending_details">Pending Detailed Specs</option>
                    <option value="completed">Completed</option>
                    <option value="in_progress">In Progress</option>
                    <option value="planned">Planned</option>
                  </select>
                </div>
              </details>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving & Re-indexing...' : editingId ? 'Save Changes' : 'Create Entry'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {/* Entries List */}
      {loading ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner label="Loading entries..." />
        </div>
      ) : filteredItems.length === 0 ? (
        <Card className="p-6 text-center text-sm text-zinc-400">
          No entries found in this section yet. Click &ldquo;Add Entry&rdquo; to create verified knowledge.
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => (
            <Card key={item.id} className="p-4 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="font-display text-sm sm:text-base font-semibold text-white">
                      {item.title}
                    </h3>
                    <Badge tone="purple">
                      {categoryLabels.get(item.category) ?? item.category}
                    </Badge>
                    <Badge
                      tone={
                        item.verificationStatus === 'verified'
                          ? 'emerald'
                          : item.verificationStatus === 'outdated'
                            ? 'gold'
                            : 'magenta'
                      }
                    >
                      {item.verificationStatus}
                    </Badge>
                    <Badge tone={item.isPublic ? 'gold' : 'purple'}>
                      {item.isPublic ? 'Public' : 'Private'}
                    </Badge>
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap">
                    {item.content}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleVerifyToggle(item)}
                    title="Toggle verification"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{item.verificationStatus === 'verified' ? 'Unverify' : 'Verify'}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => openEditForm(item)}
                    aria-label={`Edit ${item.title}`}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => void handleDelete(item.id)}
                    aria-label={`Delete ${item.title}`}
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
