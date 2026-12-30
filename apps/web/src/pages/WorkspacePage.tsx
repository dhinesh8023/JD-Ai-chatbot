import type { MutableRefObject } from 'react';
import { Badge } from '@jd-ai/ui';
import type {
  AvatarAnimationState,
  AvatarAssetConfig,
  AvatarDisplayMode,
  AvatarState,
  ChatMessage,
  ChatStatusResponse,
  LanguageOption,
  MessageFeedback,
  PersonalityMode,
  PlaybackStatus,
  RagDiagnostics,
  RecordingStatus,
  SpeechLocaleOption,
  SupportedLanguage,
  VoiceConfigResponse,
  VoiceSettings,
} from '@jd-ai/shared';
import { AvatarStage } from '../modules/avatar/AvatarStage';
import type { LiveLipSyncSignal } from '../modules/avatar/lipSyncEngine';
import { ChatWorkspace } from '../modules/chat/ChatWorkspace';

export interface WorkspacePageProps {
  avatarState: AvatarState;
  assetConfig: AvatarAssetConfig | null;
  configError: string | null;
  lipSyncSignalRef?: MutableRefObject<LiveLipSyncSignal>;
  onDisplayModeChange: (mode: AvatarDisplayMode) => void;
  onAnimationStateChange: (state: AvatarAnimationState) => void;
  messages: ChatMessage[];
  mode: PersonalityMode;
  language: SupportedLanguage;
  activeTopic?: string | null;
  conversationSummary?: string | null;
  memoryEnabled?: boolean;
  isSending: boolean;
  error: string | null;
  lastFailedPrompt: string | null;
  lastRagPreview: RagDiagnostics | null;
  lastPreLlmFollowUps: string[];
  chatStatus: ChatStatusResponse | null;
  supportedLanguages: LanguageOption[];
  statusLoading: boolean;
  onModeChange: (mode: PersonalityMode) => void;
  onLanguageChange: (language: SupportedLanguage) => void;
  onToggleMemory: () => void;
  onSendMessage: (text: string) => Promise<void>;
  onStopGeneration: () => void;
  onRetryLast: () => Promise<void>;
  onRegenerate: (assistantMessageId?: string) => Promise<void>;
  onFeedback: (messageId: string, feedback: MessageFeedback) => void;
  onNewChat: () => void;
  onClearConversation: () => void;
  onDismissError: () => void;
  voiceSettings: VoiceSettings;
  voiceConfig: VoiceConfigResponse | null;
  recordingStatus: RecordingStatus;
  interimTranscript: string;
  transcriptPreview: string;
  playbackStatus: PlaybackStatus;
  speakingMessageId: string | null;
  activeSpokenText: string;
  availableVoices: SpeechSynthesisVoice[];
  speechLocales: SpeechLocaleOption[];
  voiceError: string | null;
  sttSupported: boolean;
  isMuted?: boolean;
  onToggleMute?: () => void;
  onUpdateVoiceSettings: (patch: Partial<VoiceSettings>) => void;
  onStartRecording: (localeOverride?: string) => Promise<void>;
  onStopRecording: () => void;
  onCancelRecording: () => void;
  onTranscriptPreviewChange: (text: string) => void;
  onDiscardTranscriptPreview: () => void;
  onSpeakText: (
    text: string,
    opts?: { messageId?: string; languageHint?: string }
  ) => Promise<void>;
  onPauseSpeech: () => void;
  onResumeSpeech: () => void;
  onStopSpeech: () => void;
  onDismissVoiceError: () => void;
}

export function WorkspacePage({
  avatarState,
  assetConfig,
  configError,
  lipSyncSignalRef,
  onDisplayModeChange,
  onAnimationStateChange,
  messages,
  mode,
  language,
  activeTopic,
  conversationSummary,
  memoryEnabled,
  isSending,
  error,
  lastFailedPrompt,
  lastRagPreview,
  lastPreLlmFollowUps,
  chatStatus,
  supportedLanguages,
  statusLoading,
  onModeChange,
  onLanguageChange,
  onToggleMemory,
  onSendMessage,
  onStopGeneration,
  onRetryLast,
  onRegenerate,
  onFeedback,
  onNewChat,
  onClearConversation,
  onDismissError,
  voiceSettings,
  voiceConfig,
  recordingStatus,
  interimTranscript,
  transcriptPreview,
  playbackStatus,
  speakingMessageId,
  activeSpokenText,
  availableVoices,
  speechLocales,
  voiceError,
  sttSupported,
  isMuted = false,
  onToggleMute,
  onUpdateVoiceSettings,
  onStartRecording,
  onStopRecording,
  onCancelRecording,
  onTranscriptPreviewChange,
  onDiscardTranscriptPreview,
  onSpeakText,
  onPauseSpeech,
  onResumeSpeech,
  onStopSpeech,
  onDismissVoiceError,
}: WorkspacePageProps) {
  return (
    <div className="space-y-4 sm:space-y-5 min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="magenta">Personal AI Twin</Badge>
            <Badge tone="purple">Voice + Multilingual RAG</Badge>
          </div>
          <h2 className="mt-2 font-display text-xl sm:text-3xl font-bold tracking-tight text-white break-words">
            Meet JD-AI — Digital Identity of Dhinesh Jayavel
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-zinc-400">
            Hands-free English &amp; Tamil voice interaction, multilingual RAG, streaming responses, and isolated session memory.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        <div className="xl:col-span-5 order-2 xl:order-1 min-w-0">
          <AvatarStage
            avatarState={avatarState}
            assetConfig={assetConfig}
            configError={configError}
            recordingStatus={recordingStatus}
            playbackStatus={playbackStatus}
            speechLocale={voiceSettings.speechLocale}
            isMuted={isMuted}
            latestAssistantMessage={
              [...messages].reverse().find((m) => m.role === 'assistant' && m.content.trim()) ??
              null
            }
            lipSyncSignalRef={lipSyncSignalRef}
            onDisplayModeChange={onDisplayModeChange}
            onAnimationStateChange={onAnimationStateChange}
            onPlayLatestResponse={() => {
              const latest = [...messages]
                .reverse()
                .find((m) => m.role === 'assistant' && m.content.trim());
              if (latest) {
                void onSpeakText(latest.content, {
                  messageId: latest.id,
                  languageHint: latest.detectedLanguage,
                });
              }
            }}
            onPauseSpeech={onPauseSpeech}
            onResumeSpeech={onResumeSpeech}
            onStopSpeech={onStopSpeech}
            onToggleMute={onToggleMute}
          />
        </div>
        <div className="xl:col-span-7 order-1 xl:order-2 min-w-0">
          <ChatWorkspace
            messages={messages}
            mode={mode}
            language={language}
            activeTopic={activeTopic}
            conversationSummary={conversationSummary}
            memoryEnabled={memoryEnabled}
            isSending={isSending}
            error={error}
            lastFailedPrompt={lastFailedPrompt}
            lastRagPreview={lastRagPreview}
            lastPreLlmFollowUps={lastPreLlmFollowUps}
            chatStatus={chatStatus}
            supportedLanguages={supportedLanguages}
            statusLoading={statusLoading}
            onModeChange={onModeChange}
            onLanguageChange={onLanguageChange}
            onToggleMemory={onToggleMemory}
            onSendMessage={onSendMessage}
            onStopGeneration={onStopGeneration}
            onRetryLast={onRetryLast}
            onRegenerate={onRegenerate}
            onFeedback={onFeedback}
            onNewChat={onNewChat}
            onClearConversation={onClearConversation}
            onDismissError={onDismissError}
            voiceSettings={voiceSettings}
            voiceConfig={voiceConfig}
            recordingStatus={recordingStatus}
            interimTranscript={interimTranscript}
            transcriptPreview={transcriptPreview}
            playbackStatus={playbackStatus}
            speakingMessageId={speakingMessageId}
            activeSpokenText={activeSpokenText}
            availableVoices={availableVoices}
            speechLocales={speechLocales}
            voiceError={voiceError}
            sttSupported={sttSupported}
            onUpdateVoiceSettings={onUpdateVoiceSettings}
            onStartRecording={onStartRecording}
            onStopRecording={onStopRecording}
            onCancelRecording={onCancelRecording}
            onTranscriptPreviewChange={onTranscriptPreviewChange}
            onDiscardTranscriptPreview={onDiscardTranscriptPreview}
            onSpeakText={onSpeakText}
            onPauseSpeech={onPauseSpeech}
            onResumeSpeech={onResumeSpeech}
            onStopSpeech={onStopSpeech}
            onDismissVoiceError={onDismissVoiceError}
          />
        </div>
      </div>
    </div>
  );
}
