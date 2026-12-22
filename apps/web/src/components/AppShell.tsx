import { useState, type ReactNode } from 'react';
import {
  Activity,
  Bot,
  Menu,
  MessageSquareCode,
  Settings,
  Sparkles,
  UserCircle2,
  X,
} from 'lucide-react';
import { JD_AI_BRAND } from '@jd-ai/shared';
import { Badge } from '@jd-ai/ui';

export type NavTab = 'workspace' | 'dashboard' | 'identity' | 'settings';

export interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Bot; badge?: string }> = [
  { id: 'workspace', label: 'AI Twin Workspace', icon: MessageSquareCode },
  { id: 'dashboard', label: 'System Dashboard', icon: Activity },
  { id: 'identity', label: 'Identity Profile', icon: UserCircle2, badge: 'Phase 2' },
  { id: 'settings', label: 'Preferences', icon: Settings, badge: 'Phase 2' },
];

export function AppShell({ activeTab, onSelectTab, children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = (id: NavTab) => {
    onSelectTab(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Mobile Top Bar */}
      <header className="lg:hidden flex items-center justify-between border-b border-white/10 bg-[#0b0b12]/90 backdrop-blur-xl px-4 py-3 sticky top-0 z-30">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-amber-500">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          <div>
            <span className="font-display text-sm font-bold tracking-wide text-white">
              {JD_AI_BRAND.name}
            </span>
            <span className="ml-2 text-[10px] text-amber-300 font-medium">PHASE 1</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation"
          className="rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-200"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Sidebar (Desktop fixed, Mobile drawer) */}
      <aside
        className={`${
          mobileOpen ? 'fixed inset-y-0 left-0 z-40 flex' : 'hidden'
        } lg:flex lg:sticky lg:top-0 lg:h-screen w-72 shrink-0 flex-col justify-between border-r border-white/10 bg-[#0b0b12]/95 backdrop-blur-2xl p-5`}
      >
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
            <Badge tone="gold">v0.1</Badge>
          </div>

          <p className="mt-4 text-xs text-zinc-400 leading-relaxed">
            {JD_AI_BRAND.tagline}
          </p>

          <nav className="mt-6 space-y-1.5" aria-label="Main navigation">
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
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Architecture</span>
            <span className="font-mono text-fuchsia-300">Monorepo</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Current Stage</span>
            <span className="font-medium text-amber-300">Phase 1</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
        {children}
      </main>
    </div>
  );
}
