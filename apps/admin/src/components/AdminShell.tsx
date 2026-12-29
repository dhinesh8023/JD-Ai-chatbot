import { useState, type ReactNode } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Bot,
  Briefcase,
  Cpu,
  Database,
  FileText,
  FlaskConical,
  FolderGit2,
  Globe,
  GraduationCap,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  Sparkles,
  UserCircle2,
  Wrench,
  X,
} from 'lucide-react';
import type { AdminUser } from '@jd-ai/shared';
import { Badge, Button } from '@jd-ai/ui';

export type AdminSectionId =
  | 'overview'
  | 'playground'
  | 'personal_info'
  | 'knowledge_base'
  | 'documents'
  | 'education'
  | 'technical_skills'
  | 'projects'
  | 'internships'
  | 'achievements'
  | 'ai_personality'
  | 'ai_model'
  | 'conversations'
  | 'analytics'
  | 'voice_settings'
  | 'language_settings'
  | 'security_settings';

interface NavGroup {
  title: string;
  items: Array<{
    id: AdminSectionId;
    label: string;
    icon: typeof Activity;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Command & Telemetry',
    items: [
      { id: 'overview', label: 'Overview', icon: Activity },
      { id: 'playground', label: 'AI Testing Playground', icon: FlaskConical },
      { id: 'conversations', label: 'Conversations', icon: MessageSquare },
      { id: 'analytics', label: 'Visitor Analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'Digital Identity & RAG',
    items: [
      { id: 'personal_info', label: 'Personal Information', icon: UserCircle2 },
      { id: 'knowledge_base', label: 'Knowledge Base', icon: Database },
      { id: 'documents', label: 'Documents', icon: FileText },
      { id: 'education', label: 'Education', icon: GraduationCap },
      { id: 'technical_skills', label: 'Technical Skills', icon: Wrench },
      { id: 'projects', label: 'Projects', icon: FolderGit2 },
      { id: 'internships', label: 'Internships', icon: Briefcase },
      { id: 'achievements', label: 'Achievements', icon: Award },
    ],
  },
  {
    title: 'AI, Voice & Security',
    items: [
      { id: 'ai_personality', label: 'AI Personality Settings', icon: Bot },
      { id: 'ai_model', label: 'AI Model Settings', icon: Cpu },
      { id: 'voice_settings', label: 'Voice Settings', icon: Mic },
      { id: 'language_settings', label: 'Language Settings', icon: Globe },
      { id: 'security_settings', label: 'Security Settings', icon: Lock },
    ],
  },
];

export interface AdminShellProps {
  admin: AdminUser;
  activeSection: AdminSectionId;
  onSelectSection: (section: AdminSectionId) => void;
  onLogout: () => Promise<void>;
  children: ReactNode;
}

export function AdminShell({
  admin,
  activeSection,
  onSelectSection,
  onLogout,
  children,
}: AdminShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (id: AdminSectionId) => {
    onSelectSection(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row overflow-x-hidden">
      {/* Mobile Header */}
      <header className="lg:hidden flex items-center justify-between gap-2 border-b border-white/10 bg-[#0b0b12]/90 backdrop-blur-xl px-3 sm:px-4 py-2.5 sticky top-0 z-30">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-amber-500">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          <div className="min-w-0 truncate">
            <span className="font-display text-sm font-bold text-white">JD-AI Admin</span>
            <span className="ml-1.5 text-[10px] text-amber-300 font-medium">P7</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void onLogout()}
            aria-label="Sign out"
            className="min-h-[36px] px-2"
          >
            <LogOut className="h-4 w-4" />
          </Button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle admin navigation"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-200"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          mobileOpen ? 'fixed inset-y-0 left-0 z-40 flex' : 'hidden'
        } lg:flex lg:sticky lg:top-0 lg:h-[100dvh] w-72 max-w-[85vw] shrink-0 flex-col justify-between border-r border-white/10 bg-[#0b0b12]/95 backdrop-blur-2xl p-4 overflow-y-auto`}
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-amber-500 shadow-lg shadow-fuchsia-500/20">
                <Sparkles className="h-5 w-5 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-base font-bold text-white truncate">
                  JD-AI Admin
                </h1>
                <p className="text-[11px] text-zinc-400 truncate">Control Center</p>
              </div>
            </div>
            <Badge tone="gold">Phase 7</Badge>
          </div>

          <nav className="space-y-4" aria-label="Admin dashboard modules">
            {NAV_GROUPS.map((group) => (
              <div key={group.title} className="space-y-1">
                <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  {group.title}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                        active
                          ? 'bg-gradient-to-r from-violet-600/25 to-fuchsia-600/20 border border-fuchsia-400/35 text-white shadow-sm'
                          : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100 border border-transparent'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-fuchsia-300' : 'text-zinc-500'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-5 pt-4 border-t border-white/10 space-y-2.5">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
            <p className="font-medium text-white truncate">{admin.displayName}</p>
            <p className="text-[11px] text-zinc-400 truncate font-mono">{admin.email}</p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void onLogout()}
            className="w-full"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </Button>
        </div>
      </aside>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <main className="flex-1 min-w-0 p-3 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
        {children}
      </main>
    </div>
  );
}
