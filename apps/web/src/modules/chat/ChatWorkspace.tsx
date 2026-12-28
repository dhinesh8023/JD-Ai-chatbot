import { useState, type FormEvent } from 'react';
import {
  Bot,
  Globe,
  Mic,
  Plus,
  Send,
  Sparkles,
  Trash2,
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
  onNewChat: () => void;
  onClearConversation: () => void;
  onDismissError: () => void;
}

const SUGGESTED_QUESTIONS = [
  'Who is Dhinesh Jayavel?',
  'What technologies does he know?',
  'Tell me about his projects.',
  'What internships has he completed?',
  'What are his career goals?',
  'Can you introduce him to a recruiter?',
];

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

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
  onNewChat,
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
    <Card glow className="flex flex-col h-full min-h-[580px] p-4 sm:p-5">
      {/* Top Toolbar */}
      <div className="flex flex-col gap-3 pb-4 border-b border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-amber-500 shadow-lg shadow-fuchsia-500/20">
              <Bot className="h-4 w-4 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-semibold text-white">
                  JD-AI Assistant
                </h2>
                <Badge tone="purple">Phase 1</Badge>
              </div>
              <p className="text-xs text-zinc-400">
                Digital Twin of Dhinesh Jayavel
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {statusLoading ? (
              <LoadingSpinner size="sm" label="Checking API..." />
            ) : (
              <StatusPill
                label={chatStatus?.ready ? 'AI Online' : 'API Ready • LLM Phase 3'}
                state={chatStatus?.ready ? 'ready' : 'warning'}
              />
            )}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onNewChat}
              title="Start a new chat"
            >
              <Plus className="h-3.5 w-3.5" />
              New Chat
            </Button>

            {messages.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClearConversation}
                title="Clear conversation"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </Button>
            ) : null}
          </div>
        </div>

        {/* Personality Mode & Language Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Personality mode"
          >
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
            <span className="sr-only">Language selector</span>
            <select
              aria-label="Language selector"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as SupportedLanguage)}
              className="bg-transparent text-xs text-zinc-100 focus:outline-none cursor-pointer"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option
                  key={lang.id}
                  value={lang.id}
                  className="bg-[#111119] text-zinc-100"
                >
                  {lang.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Chat Message Area / Welcome Screen */}
      <div className="flex-1 overflow-y-auto py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="space-y-5 py-2">
            {/* Welcome Screen Hero Card */}
            <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-violet-950/40 via-[#12121c] to-fuchsia-950/25 p-5 sm:p-6 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-amber-500 shadow-lg shadow-fuchsia-500/25">
                <Sparkles className="h-6 w-6 text-white" />
              </div>

              <div className="space-y-1.5">
                <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                  Hey! I&apos;m JD-AI, the digital twin of Dhinesh Jayavel.
                </h3>
                <p className="mx-auto max-w-lg text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  Ask me anything about my skills, projects, education, experience, or interests.
                </p>
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                <Badge tone="gold">Personal &amp; Recruiter Modes</Badge>
                <Badge tone="magenta">English • Tamil • Thanglish • Hindi</Badge>
              </div>
            </div>

            {/* Suggested Questions */}
            <div>
              <p className="mb-2.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Suggested Questions
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SUGGESTED_QUESTIONS.map((question) => (
                  <button
                    key={question}
                    type="button"
                    disabled={isSending}
                    onClick={() => void onSendMessage(question)}
                    className="group flex items-center justify-between gap-2 text-left rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-200 hover:border-fuchsia-400/45 hover:bg-violet-500/10 hover:text-white transition-all"
                  >
                    <span>{question}</span>
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-zinc-500 group-hover:text-amber-400 transition-colors" />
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
                  className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-1 ${
                    isUser
                      ? 'bg-gradient-to-r from-violet-600/90 to-fuchsia-600/90 text-white shadow-md shadow-fuchsia-500/15'
                      : 'bg-white/[0.05] border border-white/10 text-zinc-100'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                  <p
                    className={`text-[10px] ${
                      isUser ? 'text-fuchsia-100/75 text-right' : 'text-zinc-500'
                    }`}
                  >
                    {formatTime(msg.createdAt)}
                  </p>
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

      {/* Message Input Composer */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex items-center gap-2 rounded-2xl border border-white/10 bg-black/45 p-2 focus-within:border-fuchsia-500/50 transition"
      >
        <button
          type="button"
          disabled
          aria-label="Microphone button placeholder (Phase 6)"
          title="Voice input activates in Phase 6"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/5 text-zinc-500 border border-white/5 cursor-not-allowed"
        >
          <Mic className="h-4 w-4" />
        </button>

        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message JD-AI (English, Tamil, Thanglish, Hindi)..."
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
