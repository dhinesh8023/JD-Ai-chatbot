import { useState, type ReactNode } from 'react';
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
  { id: 'identity', label: 'Knowledge Base', icon: UserCircle2, badge: 'Phase 2' },
  { id: 'dashboard', label: 'System Dashboard', icon: Activity },
  { id: 'settings', label: 'Preferences', icon: Settings, badge: 'Phase 4' },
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
    <div className="min-h-[100dvh] flex flex-col lg:flex-row overflow-x-hidden">
      {/* Mobile Top Bar */}
      <header className="lg:hidden flex items-center justify-between gap-2 border-b border-white/10 bg-[#0b0b12]/90 backdrop-blur-xl px-3 sm:px-4 py-2.5 sticky top-0 z-30">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-amber-500">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          <div className="min-w-0 truncate">
            <span className="font-display text-sm font-bold tracking-wide text-white">
              {JD_AI_BRAND.name}
            </span>
            <span className="ml-1.5 text-[10px] text-amber-300 font-medium">P4</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleNewChat}
            className="min-h-[36px] px-2.5"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </Button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-200"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Sidebar (Desktop fixed, Mobile drawer) */}
      <aside
        className={`${
          mobileOpen ? 'fixed inset-y-0 left-0 z-40 flex' : 'hidden'
        } lg:flex lg:sticky lg:top-0 lg:h-[100dvh] w-72 max-w-[85vw] shrink-0 flex-col justify-between border-r border-white/10 bg-[#0b0b12]/95 backdrop-blur-2xl p-4 sm:p-5 overflow-y-auto`}
      >
        <div className="space-y-5">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-amber-500 shadow-lg shadow-fuchsia-500/20">
                  <Sparkles className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h1 className="font-display text-lg font-bold tracking-tight text-white">
                    {JD_AI_BRAND.name}
                  </h1>
                  <p className="text-[11px] text-zinc-400">{JD_AI_BRAND.ownerName}</p>
                </div>
              </div>
              <Badge tone="gold">v0.4</Badge>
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
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-violet-600/25 to-fuchsia-600/20 text-white border border-fuchsia-500/35 shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 ${isActive ? 'text-fuchsia-300' : ''}`} />
                    {item.label}
                  </span>
                  {item.badge ? <Badge tone="neutral">{item.badge}</Badge> : null}
                </button>
              );
            })}
          </nav>

          {/* Conversation Sidebar + Search + Rename */}
          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Conversations
              </span>
              <span className="text-[11px] font-mono text-zinc-500">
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
                className="w-full rounded-xl border border-white/10 bg-black/40 pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-fuchsia-500/50 focus:outline-none"
              />
            </div>

            <div className="space-y-1 max-h-52 overflow-y-auto pr-1">
              {threads.length === 0 ? (
                <p className="px-2 py-2 text-[11px] text-zinc-500">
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
                      className={`group flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 text-xs transition ${
                        isSelected
                          ? 'bg-white/10 text-white border border-white/15'
                          : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200 border border-transparent'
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
                            className="text-emerald-400 hover:text-emerald-300 p-0.5"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingThreadId(null)}
                            aria-label="Cancel rename"
                            className="text-zinc-400 hover:text-white p-0.5"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSelectThread(thread.id)}
                            className="flex flex-1 items-center gap-2 text-left min-w-0"
                          >
                            <MessageSquare className="h-3.5 w-3.5 shrink-0 text-violet-400" />
                            <span className="truncate">{thread.title}</span>
                          </button>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => startRename(thread)}
                              aria-label={`Rename conversation ${thread.title}`}
                              title="Rename"
                              className="opacity-70 hover:opacity-100 text-zinc-500 hover:text-amber-300 p-0.5 transition"
                            >
                              <Edit3 className="h-3 w-3" />
                            </button>
                            {allThreadCount > 1 || thread.messages.length > 0 ? (
                              <button
                                type="button"
                                onClick={() => onDeleteThread(thread.id)}
                                aria-label={`Delete conversation ${thread.title}`}
                                title="Delete"
                                className="opacity-70 hover:opacity-100 text-zinc-500 hover:text-rose-400 p-0.5 transition"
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
            <span className="text-zinc-400">Current Stage</span>
            <span className="font-medium text-amber-300">Phase 4</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-3 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
        {children}
      </main>
    </div>
  );
}
