import { useState } from 'react';
import { AppShell, type NavTab } from './components/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { ModuleFoundationPage } from './pages/ModuleFoundationPage';
import { WorkspacePage } from './pages/WorkspacePage';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('workspace');

  return (
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'workspace' ? <WorkspacePage /> : null}
      {activeTab === 'dashboard' ? <DashboardPage /> : null}
      {activeTab === 'identity' ? (
        <ModuleFoundationPage
          title="Identity Profile"
          phase="Phase 2"
          description="Database schema (user_profiles) and RLS policies are ready. Live biography, skills, projects, education, and document uploads activate in Phase 2."
          plannedCapabilities={[
            'Personal biography & career summary',
            'Technical skills & verified projects',
            'Education, internships & certifications',
            'Document ingestion (PDF, DOCX, TXT)',
          ]}
        />
      ) : null}
      {activeTab === 'settings' ? (
        <ModuleFoundationPage
          title="User Preferences"
          phase="Phase 2 & 4"
          description="Database schema (user_preferences) is ready for persisting default personality mode, preferred language, avatar mode, and voice toggles."
          plannedCapabilities={[
            'Default personality mode (Auto / Personal / Professional)',
            'Preferred language & Thanglish support',
            'Default 3D vs Real-Photo avatar selection',
            'Voice playback & microphone defaults',
          ]}
        />
      ) : null}
    </AppShell>
  );
}

export default App;
