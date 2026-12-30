import { lazy, Suspense, useRef, useState } from 'react';
import type { ChatMessage } from '@jd-ai/shared';
import { LoadingSpinner } from '@jd-ai/ui';
import { AppShell, type NavTab } from './components/AppShell';
import { useAvatarModule } from './modules/avatar/useAvatarModule';
import { useChatModule } from './modules/chat/useChatModule';
import { useVoiceModule } from './modules/voice/useVoiceModule';
import { WorkspacePage } from './pages/WorkspacePage';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const KnowledgePage = lazy(() =>
  import('./pages/KnowledgePage').then((m) => ({ default: m.KnowledgePage }))
);
const PreferencesPage = lazy(() =>
  import('./pages/PreferencesPage').then((m) => ({ default: m.PreferencesPage }))
);

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('workspace');
  const assistantCompleteRef = useRef<(msg: ChatMessage) => void>(() => {});

  const {
    avatarState,
    assetConfig,
    configError,
    setDisplayMode,
    setAnimationState,
  } = useAvatarModule();

  const voice = useVoiceModule({
    onAvatarStateChange: setAnimationState,
  });
  assistantCompleteRef.current = voice.handleAssistantMessageComplete;

  const {
    sessionId,
    threads,
    allThreadCount,
    activeThread,
    activeThreadId,
    messages,
    mode,
    language,
    conversationSearch,
    setConversationSearch,
    isSending,
    error,
    lastFailedPrompt,
    lastRagPreview,
    lastPreLlmFollowUps,
    chatStatus,
    supportedLanguages,
    statusLoading,
    visitorMemory,
    setMode,
    setLanguage,
    toggleConversationMemory,
    createNewChat,
    selectThread,
    renameThread,
    deleteThread,
    sendMessage,
    stopGeneration,
    retryLastMessage,
    regenerateResponse,
    submitMessageFeedback,
    clearConversation,
    updateVisitorMemoryPreferences,
    clearVisitorMemory,
    dismissError,
  } = useChatModule({
    onAvatarStateChange: setAnimationState,
    onAssistantMessageComplete: (msg) => assistantCompleteRef.current(msg),
  });

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      threads={threads}
      allThreadCount={allThreadCount}
      activeThreadId={activeThreadId}
      conversationSearch={conversationSearch}
      onConversationSearchChange={setConversationSearch}
      onNewChat={createNewChat}
      onSelectThread={(id) => void selectThread(id)}
      onRenameThread={renameThread}
      onDeleteThread={deleteThread}
    >
      {activeTab === 'workspace' ? (
        <WorkspacePage
          avatarState={avatarState}
          assetConfig={assetConfig}
          configError={configError}
          lipSyncSignalRef={voice.lipSyncSignalRef}
          onDisplayModeChange={setDisplayMode}
          onAnimationStateChange={setAnimationState}
          messages={messages}
          mode={mode}
          language={language}
          activeTopic={activeThread.activeTopic}
          conversationSummary={activeThread.summary}
          memoryEnabled={activeThread.memoryEnabled}
          isSending={isSending}
          error={error}
          lastFailedPrompt={lastFailedPrompt}
          lastRagPreview={lastRagPreview}
          lastPreLlmFollowUps={lastPreLlmFollowUps}
          chatStatus={chatStatus}
          supportedLanguages={supportedLanguages}
          statusLoading={statusLoading}
          onModeChange={setMode}
          onLanguageChange={setLanguage}
          onToggleMemory={() => void toggleConversationMemory()}
          onSendMessage={sendMessage}
          onStopGeneration={stopGeneration}
          onRetryLast={retryLastMessage}
          onRegenerate={regenerateResponse}
          onFeedback={(msgId, fb) => void submitMessageFeedback(msgId, fb)}
          onNewChat={createNewChat}
          onClearConversation={() => void clearConversation()}
          onDismissError={dismissError}
          voiceSettings={voice.settings}
          voiceConfig={voice.voiceConfig}
          recordingStatus={voice.recordingStatus}
          interimTranscript={voice.interimTranscript}
          transcriptPreview={voice.transcriptPreview}
          playbackStatus={voice.playbackStatus}
          speakingMessageId={voice.speakingMessageId}
          activeSpokenText={voice.activeSpokenText}
          availableVoices={voice.availableVoices}
          speechLocales={voice.speechLocales}
          voiceError={voice.voiceError}
          sttSupported={voice.sttSupported}
          isMuted={voice.isMuted}
          onToggleMute={voice.toggleMute}
          onUpdateVoiceSettings={voice.updateSettings}
          onStartRecording={voice.startRecording}
          onStopRecording={voice.stopRecording}
          onCancelRecording={voice.cancelRecording}
          onTranscriptPreviewChange={voice.setTranscriptPreview}
          onDiscardTranscriptPreview={voice.discardPreview}
          onSpeakText={voice.speakText}
          onPauseSpeech={voice.pausePlayback}
          onResumeSpeech={voice.resumePlayback}
          onStopSpeech={voice.stopPlayback}
          onDismissVoiceError={voice.dismissVoiceError}
        />
      ) : null}

      {activeTab !== 'workspace' ? (
        <Suspense
          fallback={
            <div className="py-16 flex justify-center">
              <LoadingSpinner label="Loading workspace view..." />
            </div>
          }
        >
          {activeTab === 'dashboard' ? <DashboardPage /> : null}

          {activeTab === 'identity' ? <KnowledgePage /> : null}

          {activeTab === 'settings' ? (
            <PreferencesPage
              sessionId={sessionId}
              memory={visitorMemory}
              supportedLanguages={supportedLanguages}
              voiceSettings={voice.settings}
              voiceConfig={voice.voiceConfig}
              availableVoices={voice.availableVoices}
              speechLocales={voice.speechLocales}
              onUpdateVoiceSettings={voice.updateSettings}
              onUpdateMemory={updateVisitorMemoryPreferences}
              onClearMemory={clearVisitorMemory}
            />
          ) : null}
        </Suspense>
      ) : null}
    </AppShell>
  );
}

export default App;
