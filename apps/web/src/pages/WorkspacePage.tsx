import { Badge } from '@jd-ai/ui';
import type {
  AvatarAnimationState,
  AvatarAssetConfig,
  AvatarDisplayMode,
  AvatarState,
  ChatMessage,
  ChatStatusResponse,
  PersonalityMode,
  SupportedLanguage,
} from '@jd-ai/shared';
import { AvatarStage } from '../modules/avatar/AvatarStage';
import { ChatWorkspace } from '../modules/chat/ChatWorkspace';

export interface WorkspacePageProps {
  avatarState: AvatarState;
  assetConfig: AvatarAssetConfig | null;
  configError: string | null;
  onDisplayModeChange: (mode: AvatarDisplayMode) => void;
  onAnimationStateChange: (state: AvatarAnimationState) => void;
  messages: ChatMessage[];
  mode: PersonalityMode;
  language: SupportedLanguage;
  isSending: boolean;
  error: string | null;
  chatStatus: ChatStatusResponse | null;
  statusLoading: boolean;
  onModeChange: (mode: PersonalityMode) => void;
  onLanguageChange: (language: SupportedLanguage) => void;
  onSendMessage: (text: string) => Promise<void>;
  onNewChat: () => void;
  onClearConversation: () => void;
  onDismissError: () => void;
}

export function WorkspacePage({
  avatarState,
  assetConfig,
  configError,
  onDisplayModeChange,
  onAnimationStateChange,
  messages,
  mode,
  language,
  isSending,
  error,
  chatStatus,
  statusLoading,
  onModeChange,
  onLanguageChange,
  onSendMessage,
  onNewChat,
  onClearConversation,
  onDismissError,
}: WorkspacePageProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Badge tone="magenta">Personal AI Twin</Badge>
            <Badge tone="purple">Modular Architecture</Badge>
          </div>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Meet JD-AI — Digital Identity of Dhinesh Jayavel
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Independent Chat and Avatar modules communicating through a shared application bridge.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-5">
          <AvatarStage
            avatarState={avatarState}
            assetConfig={assetConfig}
            configError={configError}
            onDisplayModeChange={onDisplayModeChange}
            onAnimationStateChange={onAnimationStateChange}
          />
        </div>
        <div className="xl:col-span-7">
          <ChatWorkspace
            messages={messages}
            mode={mode}
            language={language}
            isSending={isSending}
            error={error}
            chatStatus={chatStatus}
            statusLoading={statusLoading}
            onModeChange={onModeChange}
            onLanguageChange={onLanguageChange}
            onSendMessage={onSendMessage}
            onNewChat={onNewChat}
            onClearConversation={onClearConversation}
            onDismissError={onDismissError}
          />
        </div>
      </div>
    </div>
  );
}
