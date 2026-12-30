import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import type { AdminAuthResponse, AdminUser, KnowledgeCategory } from '@jd-ai/shared';
import { Badge, LoadingSpinner } from '@jd-ai/ui';
import { AdminShell, type AdminSectionId } from './components/AdminShell';
import { LoginPage } from './components/LoginPage';
import { OverviewSection } from './pages/OverviewSection';
import { adminApi, setUnauthorizedHandler } from './services/adminApi';

const AnalyticsSection = lazy(() =>
  import('./pages/AnalyticsSection').then((m) => ({ default: m.AnalyticsSection }))
);
const ConfigSection = lazy(() =>
  import('./pages/ConfigSection').then((m) => ({ default: m.ConfigSection }))
);
const ConversationsSection = lazy(() =>
  import('./pages/ConversationsSection').then((m) => ({ default: m.ConversationsSection }))
);
const DocumentsSection = lazy(() =>
  import('./pages/DocumentsSection').then((m) => ({ default: m.DocumentsSection }))
);
const KnowledgeCrudSection = lazy(() =>
  import('./pages/KnowledgeCrudSection').then((m) => ({ default: m.KnowledgeCrudSection }))
);
const PlaygroundSection = lazy(() =>
  import('./pages/PlaygroundSection').then((m) => ({ default: m.PlaygroundSection }))
);
const SecuritySection = lazy(() =>
  import('./pages/SecuritySection').then((m) => ({ default: m.SecuritySection }))
);

const ALL_CATEGORIES: KnowledgeCategory[] = [
  'personal_introduction',
  'academic_background',
  'technical_skills',
  'programming_languages',
  'frameworks_and_libraries',
  'projects',
  'internships',
  'certifications',
  'achievements',
  'career_goals',
  'hobbies_and_interests',
  'professional_experience',
  'portfolio_and_social_links',
];

export function App() {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [usingDevPassword, setUsingDevPassword] = useState(false);
  const [activeSection, setActiveSection] = useState<AdminSectionId>('overview');
  const [inspectConversationId, setInspectConversationId] = useState<string | null>(null);

  const handleUnauthorized = useCallback(() => {
    setAdmin(null);
    setSessionNotice('Administrator session expired or signed out. Please sign in again.');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(handleUnauthorized);
    adminApi
      .me()
      .then((res) => {
        setAdmin(res.admin);
        setSessionNotice(null);
      })
      .catch(() => {
        setAdmin(null);
      })
      .finally(() => setCheckingAuth(false));

    return () => setUnauthorizedHandler(null);
  }, [handleUnauthorized]);

  const handleLoginSuccess = (auth: AdminAuthResponse) => {
    setAdmin(auth.admin);
    setUsingDevPassword(Boolean(auth.usingDefaultDevPassword));
    setSessionNotice(null);
  };

  const handleLogout = async () => {
    await adminApi.logout();
    setAdmin(null);
    setSessionNotice(null);
  };

  if (checkingAuth) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center">
        <LoadingSpinner label="Verifying administrator session..." />
      </div>
    );
  }

  if (!admin) {
    return <LoginPage onSuccess={handleLoginSuccess} sessionExpiredNotice={sessionNotice} />;
  }

  return (
    <AdminShell
      admin={admin}
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      onLogout={handleLogout}
    >
      {usingDevPassword ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <span>
            Development bootstrap password is active. Rotate it in{' '}
            <strong>Security Settings</strong> or configure <span className="font-mono">ADMIN_PASSWORD</span> in <span className="font-mono">.env</span>.
          </span>
          <Badge tone="gold">Dev Bootstrap</Badge>
        </div>
      ) : null}

      <Suspense
        fallback={
          <div className="py-16 flex justify-center">
            <LoadingSpinner label="Loading admin module..." />
          </div>
        }
      >
        {activeSection === 'overview' ? (
          <OverviewSection
            onOpenConversation={(id) => {
              setInspectConversationId(id);
              setActiveSection('conversations');
            }}
          />
        ) : null}

        {activeSection === 'playground' ? <PlaygroundSection /> : null}

        {activeSection === 'personal_info' ? (
          <KnowledgeCrudSection
            badgeLabel="Identity Profile"
            title="Personal Information & Career Profile"
            description="Maintain Dhinesh Jayavel's biography, career goals, interests, and verified social/portfolio links."
            categories={[
              'personal_introduction',
              'career_goals',
              'hobbies_and_interests',
              'portfolio_and_social_links',
            ]}
          />
        ) : null}

        {activeSection === 'knowledge_base' ? (
          <KnowledgeCrudSection
            badgeLabel="All 13 Categories"
            title="Complete Knowledge Base"
            description="Create, edit, verify, toggle visibility, and delete facts across all JD-AI knowledge categories."
            categories={ALL_CATEGORIES}
          />
        ) : null}

        {activeSection === 'documents' ? <DocumentsSection /> : null}

        {activeSection === 'education' ? (
          <KnowledgeCrudSection
            badgeLabel="Academic Records"
            title="Education & Certifications"
            description="Manage verified degree records, CGPA figures, academic milestones, and certifications."
            categories={['academic_background', 'certifications']}
          />
        ) : null}

        {activeSection === 'technical_skills' ? (
          <KnowledgeCrudSection
            badgeLabel="Skills Matrix"
            title="Technical Skills & Stack"
            description="Maintain programming languages, frameworks, libraries, databases, and tooling expertise."
            categories={[
              'technical_skills',
              'programming_languages',
              'frameworks_and_libraries',
            ]}
          />
        ) : null}

        {activeSection === 'projects' ? (
          <KnowledgeCrudSection
            badgeLabel="Portfolio"
            title="Projects Portfolio"
            description="Add, update, and verify completed and ongoing software projects."
            categories={['projects']}
          />
        ) : null}

        {activeSection === 'internships' ? (
          <KnowledgeCrudSection
            badgeLabel="Work History"
            title="Internships & Experience"
            description="Distinguish verified internships, freelance projects, and professional work experience clearly."
            categories={['internships', 'professional_experience']}
          />
        ) : null}

        {activeSection === 'achievements' ? (
          <KnowledgeCrudSection
            badgeLabel="Honors & Awards"
            title="Achievements & Recognition"
            description="Manage verified hackathon awards, honors, and milestone achievements."
            categories={['achievements']}
          />
        ) : null}

        {activeSection === 'ai_personality' ? (
          <ConfigSection kind="ai_personality" />
        ) : null}

        {activeSection === 'ai_model' ? <ConfigSection kind="ai_model" /> : null}

        {activeSection === 'avatar_settings' ? (
          <ConfigSection kind="avatar_settings" />
        ) : null}

        {activeSection === 'voice_settings' ? (
          <ConfigSection kind="voice_settings" />
        ) : null}

        {activeSection === 'language_settings' ? (
          <ConfigSection kind="language_settings" />
        ) : null}

        {activeSection === 'conversations' ? (
          <ConversationsSection initialConversationId={inspectConversationId} />
        ) : null}

        {activeSection === 'analytics' ? <AnalyticsSection /> : null}

        {activeSection === 'security_settings' ? <SecuritySection /> : null}
      </Suspense>
    </AdminShell>
  );
}

export default App;
