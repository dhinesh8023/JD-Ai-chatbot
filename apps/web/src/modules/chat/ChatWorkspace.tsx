import { useState, type FormEvent } from 'react';
import {
  Bot,
  Globe,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import {
  PERSONALITY_MODES,
  SUPPORTED_LANGUAGES,
  type ChatMessage,
  type ChatStatusResponse,
  type PersonalityMode,
  type SupportedLanguage,
} from '@jd-ai/shared';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingSpinner,
  StatusPill,
} from '@jd-ai/ui';

export interface ChatWorkspaceProps {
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
  onClearConversation: () => void;
  onDismissError: () => void;
}

const STARTER_PROMPTS = [
  'Who is Dhinesh Jayavel?',
  'What technologies does he specialize in?',
  'Tell me about his Campus Lost and Found project.',
  'Dhinesh enna projects pannirukaaru?',
];

export function ChatWorkspace({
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
  onClearConversation,
  onDismissError,
}: ChatWorkspaceProps) {
  const [draft, setDraft] = useState('');

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim() || isSending) return;
    const text = draft;
    setDraft('');
    await onSendMessage(text);
  };

  return (
    <Card glow className="flex flex-col h-full min-h-[540px] p-4 sm:p-5">
      {/* Top Toolbar */}
      <div className="flex flex-col gap-3 pb-4 border-b border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 shadow-lg shadow-fuchsia-500/20">
              <Bot className="h-4 w-4 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-semibold text-white">
                  JD-AI Conversational Workspace
                </h2>
                <Badge tone="purple">RAG Foundation</Badge>
              </div>
              <p className="text-xs text-zinc-400">
                Personal AI Twin • Grounded in verified Dhinesh Jayavel data
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {statusLoading ? (
              <LoadingSpinner size="sm" label="Checking API..." />
            ) : (
              <StatusPill
                label={
                  chatStatus?.ready
                    ? 'AI Online'
                    : 'Phase 1 • API Connected (LLM Phase 3)'
                }
                state={chatStatus?.ready ? 'ready' : 'warning'}
              />
            )}
            {messages.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClearConversation}
                title="Reset conversation"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            ) : null}
          </div>
        </div>

        {/* Mode & Language Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Personality mode">
            {PERSONALITY_MODES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onModeChange(item.id)}
                title={item.description}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-all ${
                  mode === item.id
                    ? 'border-fuchsia-400/50 bg-fuchsia-500/20 text-white shadow-sm shadow-fuchsia-500/20'
                    : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-zinc-300">
            <Globe className="h-3.5 w-3.5 text-amber-400" />
            <span className="sr-only">Language</span>
            <select
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as SupportedLanguage)}
              className="bg-transparent text-xs text-zinc-100 focus:outline-none cursor-pointer"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id} className="bg-[#111119] text-zinc-100">
                  {lang.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="space-y-4">
            <EmptyState
              icon={<Sparkles className="h-5 w-5" />}
              title="JD-AI Conversation Workspace Ready"
              description={
                chatStatus?.message ||
                'Ask anything about Dhinesh Jayavel. Live RAG inference and Supabase knowledge search connect in Phases 2–3.'
              }
            />
            <div>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Sample Prompts (Test API Request Flow)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isSending}
                    onClick={() => void onSendMessage(prompt)}
                    className="text-left rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-300 hover:border-violet-400/40 hover:bg-violet-500/10 hover:text-white transition"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser ? (
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-600/20 border border-violet-500/30 text-fuchsia-300">
                    <Bot className="h-4 w-4" />
                  </div>
                ) : null}

                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-gradient-to-r from-violet-600/90 to-fuchsia-600/90 text-white shadow-md shadow-fuchsia-500/15'
                      : 'bg-white/[0.05] border border-white/10 text-zinc-100'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                </div>

                {isUser ? (
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 border border-white/10 text-zinc-200">
                    <User className="h-4 w-4" />
                  </div>
                ) : null}
              </div>
            );
          })
        )}

        {isSending ? (
          <div className="flex items-center gap-2.5 pl-1 text-zinc-400">
            <LoadingSpinner size="sm" label="Sending request to /api/chat..." />
          </div>
        ) : null}
      </div>

      {/* Honest Error / Unconfigured Banner */}
      {error ? (
        <div className="mb-3">
          <ErrorBanner
            title="Backend Response"
            message={error}
            action={
              <Button variant="ghost" size="sm" onClick={onDismissError}>
                Dismiss
              </Button>
            }
          />
        </div>
      ) : null}

      {/* Composer */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex items-center gap-2 rounded-2xl border border-white/10 bg-black/40 p-2 focus-within:border-fuchsia-500/50 transition"
      >
        <button
          type="button"
          disabled
          title="Voice input connects in Phase 6"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/5 text-zinc-500 cursor-not-allowed"
        >
          <Mic className="h-4 w-4" />
        </button>

        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask JD-AI about Dhinesh Jayavel (English, Tamil, Thanglish, Hindi)..."
          className="flex-1 bg-transparent px-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
        />

        <Button type="submit" size="sm" disabled={isSending || !draft.trim()}>
          <Send className="h-3.5 w-3.5" />
          <span>Send</span>
        </Button>
      </form>
    </Card>
  );
}
