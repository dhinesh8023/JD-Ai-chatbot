import { useState } from 'react';
import { AppShell, type NavTab } from './components/AppShell';
import { useAvatarModule } from './modules/avatar/useAvatarModule';
import { useChatModule } from './modules/chat/useChatModule';
import { DashboardPage } from './pages/DashboardPage';
import { ModuleFoundationPage } from './pages/ModuleFoundationPage';
import { WorkspacePage } from './pages/WorkspacePage';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('workspace');

  const {
    avatarState,
    assetConfig,
    configError,
    setDisplayMode,
    setAnimationState,
  } = useAvatarModule();

  const {
    threads,
    activeThreadId,
    messages,
    mode,
    language,
    isSending,
    error,
    chatStatus,
    statusLoading,
    setMode,
    setLanguage,
    createNewChat,
    selectThread,
    deleteThread,
    sendMessage,
    clearConversation,
    dismissError,
  } = useChatModule({
    onAvatarStateChange: setAnimationState,
  });

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      threads={threads}
      activeThreadId={activeThreadId}
      onNewChat={createNewChat}
      onSelectThread={selectThread}
      onDeleteThread={deleteThread}
    >
      {activeTab === 'workspace' ? (
        <WorkspacePage
          avatarState={avatarState}
          assetConfig={assetConfig}
          configError={configError}
          onDisplayModeChange={setDisplayMode}
          onAnimationStateChange={setAnimationState}
          messages={messages}
          mode={mode}
          language={language}
          isSending={isSending}
          error={error}
          chatStatus={chatStatus}
          statusLoading={statusLoading}
          onModeChange={setMode}
          onLanguageChange={setLanguage}
          onSendMessage={sendMessage}
          onNewChat={createNewChat}
          onClearConversation={clearConversation}
          onDismissError={dismissError}
        />
      ) : null}

      {activeTab === 'dashboard' ? <DashboardPage /> : null}

      {activeTab === 'identity' ? (
        <ModuleFoundationPage
          title="Identity Profile"
          phase="Phase 2"
          description="Database schema (user_profiles, knowledge_documents) and RLS policies are ready. Live biography, skills, projects, education, and document uploads activate in Phase 2."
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
          description="Database schema (user_preferences, system_settings) is ready for persisting default personality mode, preferred language, avatar mode, and voice toggles."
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
