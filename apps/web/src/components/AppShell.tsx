import { useEffect, useState, type ReactNode } from 'react';
import {
  Activity,
  Bot,
  Check,
  Edit3,
  Menu,
  MessageSquare,
  MessageSquareCode,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  UserCircle2,
  X,
} from 'lucide-react';
import { JD_AI_BRAND } from '@jd-ai/shared';
import { Badge, Button } from '@jd-ai/ui';
import type { ConversationThread } from '../modules/chat/useChatModule';

export type NavTab = 'workspace' | 'dashboard' | 'identity' | 'settings';

export interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  threads: ConversationThread[];
  allThreadCount: number;
  activeThreadId: string;
  conversationSearch: string;
  onConversationSearchChange: (value: string) => void;
  onNewChat: () => void;
  onSelectThread: (threadId: string) => void;
  onRenameThread: (threadId: string, title: string) => Promise<void>;
  onDeleteThread: (threadId: string) => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Bot; badge?: string }> = [
  { id: 'workspace', label: 'AI Twin Workspace', icon: MessageSquareCode },
  { id: 'identity', label: 'Knowledge Base', icon: UserCircle2, badge: 'RAG' },
  { id: 'dashboard', label: 'System Dashboard', icon: Activity },
  { id: 'settings', label: 'Preferences', icon: Settings, badge: 'Voice & Mem' },
];

export function AppShell({
  activeTab,
  onSelectTab,
  threads,
  allThreadCount,
  activeThreadId,
  conversationSearch,
  onConversationSearchChange,
  onNewChat,
  onSelectThread,
  onRenameThread,
  onDeleteThread,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [editingThreadId, setEditingThreadId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleNavClick = (id: NavTab) => {
    onSelectTab(id);
    setMobileOpen(false);
  };

  const handleSelectThread = (threadId: string) => {
    onSelectThread(threadId);
    onSelectTab('workspace');
    setMobileOpen(false);
  };

  const handleNewChat = () => {
    onNewChat();
    onSelectTab('workspace');
    setMobileOpen(false);
  };

  const startRename = (thread: ConversationThread) => {
    setEditingThreadId(thread.id);
    setRenameDraft(thread.title);
  };

  const submitRename = async (threadId: string) => {
    if (renameDraft.trim()) {
      await onRenameThread(threadId, renameDraft);
    }
    setEditingThreadId(null);
  };

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-violet-700 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-xl"
      >
        Skip to main content
      </a>

      {/* Mobile Top Bar */}
      <header className="lg:hidden flex items-center justify-between gap-2 border-b border-white/10 bg-[#0b0b12]/90 backdrop-blur-xl px-3 sm:px-4 py-2.5 sticky top-0 z-30">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-amber-500 shadow-md shadow-fuchsia-500/20">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          <div className="min-w-0 truncate">
            <span className="font-display text-sm font-bold tracking-wide text-white">
              {JD_AI_BRAND.name}
            </span>
            <span className="ml-1.5 text-[10px] text-amber-300 font-medium">Twin</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleNewChat}
            className="min-h-[38px] px-2.5"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </Button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Toggle navigation'}
            aria-expanded={mobileOpen}
            aria-controls="jd-mobile-sidebar"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] p-2 text-zinc-100 hover:bg-white/10 transition"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-30 bg-black/70 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      {/* Sidebar (Desktop sticky, Mobile slide-out drawer) */}
      <aside
        id="jd-mobile-sidebar"
        aria-label="JD-AI Sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex lg:sticky lg:top-0 lg:h-[100dvh] w-72 max-w-[85vw] shrink-0 flex-col justify-between border-r border-white/10 bg-[#0b0b12]/95 backdrop-blur-2xl p-4 sm:p-5 overflow-y-auto transition-transform duration-300 ease-out motion-reduce:transition-none ${
          mobileOpen ? 'translate-x-0 shadow-2xl shadow-black/80' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="space-y-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-amber-500 shadow-lg shadow-fuchsia-500/25">
                  <Sparkles className="h-5 w-5 text-white" />
                </div>
                <div className="min-w-0">
                  <h1 className="font-display text-lg font-bold tracking-tight text-white truncate">
                    {JD_AI_BRAND.name}
                  </h1>
                  <p className="text-[11px] text-zinc-400 truncate">{JD_AI_BRAND.ownerName}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Badge tone="gold">v1.0</Badge>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close sidebar"
                  className="lg:hidden min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-white/10 bg-white/5 text-zinc-300 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <p className="mt-3 text-xs text-zinc-400 leading-relaxed">
              {JD_AI_BRAND.tagline}
            </p>
          </div>

          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={handleNewChat}
            className="w-full"
          >
            <Plus className="h-4 w-4" />
            New Chat
          </Button>

          <nav className="space-y-1.5" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full min-h-[42px] flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-violet-600/25 via-fuchsia-600/20 to-amber-500/10 text-white border border-fuchsia-500/40 shadow-sm shadow-fuchsia-500/10'
                      : 'text-zinc-300 hover:text-white hover:bg-white/[0.06] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-fuchsia-300' : 'text-zinc-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge ? <Badge tone="neutral">{item.badge}</Badge> : null}
                </button>
              );
            })}
          </nav>

          {/* Conversation Sidebar + Search + Rename */}
          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Conversations
              </span>
              <span className="text-[11px] font-mono text-zinc-400">
                {threads.length}/{allThreadCount}
              </span>
            </div>

            <div className="relative">
              <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={conversationSearch}
                onChange={(e) => onConversationSearchChange(e.target.value)}
                placeholder="Search conversations..."
                aria-label="Search conversations"
                className="w-full min-h-[36px] rounded-xl border border-white/10 bg-black/45 pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-fuchsia-500/50 focus:outline-none"
              />
            </div>

            <div className="space-y-1 max-h-52 overflow-y-auto pr-1">
              {threads.length === 0 ? (
                <p className="px-2 py-2 text-[11px] text-zinc-400">
                  No matching conversations.
                </p>
              ) : (
                threads.map((thread) => {
                  const isSelected =
                    thread.id === activeThreadId && activeTab === 'workspace';
                  const isEditing = editingThreadId === thread.id;

                  return (
                    <div
                      key={thread.id}
                      className={`group min-h-[38px] flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-1.5 text-xs transition ${
                        isSelected
                          ? 'bg-white/[0.11] text-white border border-fuchsia-400/30 shadow-sm'
                          : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white border border-transparent'
                      }`}
                    >
                      {isEditing ? (
                        <div className="flex flex-1 items-center gap-1 min-w-0">
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void submitRename(thread.id);
                              if (e.key === 'Escape') setEditingThreadId(null);
                            }}
                            aria-label="Rename conversation input"
                            className="min-w-0 flex-1 rounded-lg border border-fuchsia-500/40 bg-black/60 px-2 py-1 text-xs text-white focus:outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => void submitRename(thread.id)}
                            aria-label="Save conversation name"
                            className="text-emerald-400 hover:text-emerald-300 p-1"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingThreadId(null)}
                            aria-label="Cancel rename"
                            className="text-zinc-400 hover:text-white p-1"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSelectThread(thread.id)}
                            className="flex flex-1 items-center gap-2 text-left min-w-0 py-1"
                          >
                            <MessageSquare className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-fuchsia-300' : 'text-violet-400'}`} />
                            <span className="truncate">{thread.title}</span>
                          </button>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => startRename(thread)}
                              aria-label={`Rename conversation ${thread.title}`}
                              title="Rename"
                              className="opacity-80 hover:opacity-100 text-zinc-400 hover:text-amber-300 p-1 transition"
                            >
                              <Edit3 className="h-3 w-3" />
                            </button>
                            {allThreadCount > 1 || thread.messages.length > 0 ? (
                              <button
                                type="button"
                                onClick={() => onDeleteThread(thread.id)}
                                aria-label={`Delete conversation ${thread.title}`}
                                title="Delete"
                                className="opacity-80 hover:opacity-100 text-zinc-400 hover:text-rose-400 p-1 transition"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Architecture</span>
            <span className="font-mono text-fuchsia-300">Monorepo</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Release</span>
            <span className="font-medium text-amber-300">Phase 10</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 min-w-0 p-3 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto focus:outline-none"
      >
        {children}
      </main>
    </div>
  );
}
