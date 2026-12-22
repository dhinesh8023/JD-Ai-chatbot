import { Badge } from '@jd-ai/ui';
import { AvatarStage } from '../modules/avatar/AvatarStage';
import { useAvatarModule } from '../modules/avatar/useAvatarModule';
import { ChatWorkspace } from '../modules/chat/ChatWorkspace';
import { useChatModule } from '../modules/chat/useChatModule';

export function WorkspacePage() {
  const {
    avatarState,
    assetConfig,
    configError,
    setDisplayMode,
    setAnimationState,
  } = useAvatarModule();

  const {
    messages,
    mode,
    language,
    isSending,
    error,
    chatStatus,
    statusLoading,
    setMode,
    setLanguage,
    sendMessage,
    clearConversation,
    dismissError,
  } = useChatModule({
    onAvatarStateChange: setAnimationState,
  });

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
            onDisplayModeChange={setDisplayMode}
            onAnimationStateChange={setAnimationState}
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
            onModeChange={setMode}
            onLanguageChange={setLanguage}
            onSendMessage={sendMessage}
            onClearConversation={clearConversation}
            onDismissError={dismissError}
          />
        </div>
      </div>
    </div>
  );
}
