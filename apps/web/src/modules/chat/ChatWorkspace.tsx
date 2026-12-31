import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Bot,
  BrainCircuit,
  Check,
  Copy,
  Edit3,
  Globe,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  User,
  Volume2,
  X,
} from 'lucide-react';
import {
  BUILTIN_LANGUAGES,
  PERSONALITY_MODES,
  SPEECH_LOCALES,
  type ChatMessage,
  type ChatStatusResponse,
  type LanguageOption,
  type MessageFeedback,
  type PersonalityMode,
  type PlaybackStatus,
  type RagDiagnostics,
  type RecordingStatus,
  type SpeechLocaleOption,
  type SupportedLanguage,
  type VoiceConfigResponse,
  type VoiceSettings,
} from '@jd-ai/shared';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  StatusPill,
} from '@jd-ai/ui';
import { VoicePlayerBar } from '../voice/VoicePlayerBar';

export interface ChatWorkspaceProps {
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
  supportedLanguages?: LanguageOption[];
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
  speechLocales?: SpeechLocaleOption[];
  voiceError: string | null;
  sttSupported: boolean;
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
  activeTopic,
  conversationSummary,
  memoryEnabled = true,
  isSending,
  error,
  lastFailedPrompt,
  lastRagPreview,
  lastPreLlmFollowUps,
  chatStatus,
  supportedLanguages = BUILTIN_LANGUAGES,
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
  speechLocales = SPEECH_LOCALES,
  voiceError,
  sttSupported,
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
}: ChatWorkspaceProps) {
  const [draft, setDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el || messages.length === 0) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages.length, isSending]);

  const handleConfirmTranscriptSend = async () => {
    const cleaned = transcriptPreview.trim();
    if (!cleaned || isSending) return;
    onStopSpeech();
    onDiscardTranscriptPreview();
    await onSendMessage(cleaned);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim() || isSending) return;
    onStopSpeech();
    const text = draft;
    setDraft('');
    await onSendMessage(text);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const lastAssistant = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant');

  return (
    <Card
      glow
      className="flex flex-col h-full min-h-[480px] sm:min-h-[580px] xl:max-h-[780px] p-3 sm:p-5 min-w-0"
    >
      {/* Top Toolbar */}
      <div className="flex flex-col gap-3 pb-3.5 sm:pb-4 border-b border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-amber-500 shadow-lg shadow-fuchsia-500/20">
              <Bot className="h-4 w-4 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="font-display text-sm sm:text-base font-semibold text-white truncate">
                  JD-AI Assistant
                </h2>
                <Badge tone="purple">Context &amp; Memory</Badge>
              </div>
              <p className="text-[11px] sm:text-xs text-zinc-400 truncate">
                Digital Twin of Dhinesh Jayavel
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {statusLoading ? (
              <StatusPill label="Checking API..." state="idle" />
            ) : (
              <StatusPill
                label={
                  chatStatus?.ready
                    ? `AI Ready (${chatStatus.activeProvider})`
                    : 'RAG + Memory Ready • Set LLM Key'
                }
                state={chatStatus?.ready ? 'ready' : 'warning'}
              />
            )}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onNewChat}
              title="Start a new chat"
              className="min-h-[36px]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Chat</span>
            </Button>

            {messages.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClearConversation}
                title="Clear conversation"
                className="min-h-[36px]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear</span>
              </Button>
            ) : null}
          </div>
        </div>

        {/* Personality Mode, Language & Memory Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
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
                className={`min-h-[34px] rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-medium border transition-all ${
                  mode === item.id
                    ? 'border-fuchsia-400/50 bg-fuchsia-500/20 text-white shadow-sm shadow-fuchsia-500/20'
                    : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-200 hover:bg-white/5'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleMemory}
              title="Toggle short-term conversation context memory"
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                memoryEnabled
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                  : 'border-white/10 bg-white/[0.03] text-zinc-400'
              }`}
            >
              <BrainCircuit className="h-3.5 w-3.5 shrink-0" />
              <span>Memory {memoryEnabled ? 'On' : 'Off'}</span>
            </button>

            <label className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-zinc-300">
              <Globe className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span className="sr-only">Language selector</span>
              <select
                aria-label="Language selector"
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as SupportedLanguage)}
                className="bg-transparent text-xs text-zinc-100 focus:outline-none cursor-pointer"
              >
                {supportedLanguages.map((lang) => (
                  <option
                    key={lang.id}
                    value={lang.id}
                    className="bg-[#111119] text-zinc-100"
                  >
                    {lang.nativeLabel && lang.nativeLabel !== lang.label
                      ? `${lang.label} (${lang.nativeLabel})`
                      : lang.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Active Topic & Rolling Summary Strip */}
        {(activeTopic || conversationSummary) && memoryEnabled ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-violet-500/20 bg-violet-950/20 px-3 py-1.5 text-[11px] text-zinc-300">
            {activeTopic ? (
              <Badge tone="gold">Topic: {activeTopic}</Badge>
            ) : null}
            {conversationSummary ? (
              <span className="truncate text-zinc-400">{conversationSummary}</span>
            ) : null}
          </div>
        ) : null}

        {/* Voice Controls & TTS Playback Bar */}
        <VoicePlayerBar
          playbackStatus={playbackStatus}
          activeSpokenText={activeSpokenText}
          settings={voiceSettings}
          speechLocales={speechLocales}
          availableVoices={availableVoices}
          voiceConfig={voiceConfig}
          onUpdateSettings={onUpdateVoiceSettings}
          onPause={onPauseSpeech}
          onResume={onResumeSpeech}
          onStop={onStopSpeech}
          onReplayLast={
            lastAssistant
              ? () =>
                  void onSpeakText(lastAssistant.content, {
                    messageId: lastAssistant.id,
                    languageHint: lastAssistant.detectedLanguage,
                  })
              : undefined
          }
        />
      </div>

      {/* Chat Message Area / Welcome Screen */}
      <div
        ref={messagesContainerRef}
        role="log"
        aria-label="Conversation messages"
        aria-live="polite"
        className="flex-1 overflow-y-auto py-3 sm:py-4 space-y-4 min-w-0 pr-0.5"
      >
        {messages.length === 0 ? (
          <div className="space-y-5 py-1">
            {/* Welcome Screen Hero Card */}
            <div className="relative overflow-hidden rounded-2xl border border-fuchsia-400/20 bg-gradient-to-br from-violet-950/50 via-[#12121d] to-fuchsia-950/30 p-4 sm:p-6 text-center space-y-3 shadow-inner shadow-violet-500/10">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-16 right-8 h-32 w-32 rounded-full bg-amber-400/10 blur-2xl"
              />
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-amber-500 shadow-lg shadow-fuchsia-500/30 ring-1 ring-white/20">
                <Sparkles className="h-6 w-6 text-white" />
              </div>

              <div className="space-y-1.5 relative">
                <h3 className="font-display text-base sm:text-xl font-bold text-white break-words">
                  Hey! I&apos;m JD-AI, the digital twin of Dhinesh Jayavel.
                </h3>
                <p className="mx-auto max-w-lg text-xs sm:text-sm text-zinc-200/90 leading-relaxed">
                  Ask me anything about my skills, projects, education, experience, or interests.
                </p>
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-center gap-1.5 relative">
                <Badge tone="gold">Multi-Turn Memory &amp; Streaming</Badge>
                <Badge tone="magenta">English • Tamil • Thanglish • Hindi</Badge>
              </div>
            </div>

            {/* Suggested Questions */}
            <div>
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Suggested Questions
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SUGGESTED_QUESTIONS.map((question) => (
                  <button
                    key={question}
                    type="button"
                    disabled={isSending}
                    onClick={() => void onSendMessage(question)}
                    className="group flex items-center justify-between gap-2.5 text-left rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs text-zinc-100 hover:border-fuchsia-400/50 hover:bg-gradient-to-r hover:from-violet-600/15 hover:to-fuchsia-600/10 hover:text-white transition-all min-h-[46px]"
                  >
                    <span className="break-words">{question}</span>
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-zinc-400 group-hover:text-amber-300 transition-colors" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isLatestAssistant = lastAssistant?.id === msg.id;
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-2 sm:gap-3 ${
                  isUser ? 'justify-end' : 'justify-start'
                }`}
              >
                {!isUser ? (
                  <div
                    aria-hidden="true"
                    className="mt-0.5 flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600/30 to-fuchsia-600/20 border border-violet-400/35 text-fuchsia-200 shadow-sm"
                  >
                    <Bot className="h-4 w-4" />
                  </div>
                ) : null}

                <div
                  className={`max-w-[88%] sm:max-w-[82%] min-w-0 rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 text-xs sm:text-sm leading-relaxed space-y-2 transition-all duration-200 ${
                    isUser
                      ? 'bg-gradient-to-br from-violet-600 via-fuchsia-600 to-pink-600/95 text-white shadow-md shadow-fuchsia-500/20 border border-fuchsia-300/25'
                      : 'bg-[#161624]/90 border border-white/[0.1] text-zinc-100 shadow-md shadow-black/30'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{msg.content}</p>

                  {/* Source Attribution */}
                  {!isUser && msg.sources && msg.sources.length > 0 ? (
                    <div className="pt-2 border-t border-white/10 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
                        <BookOpen className="h-3 w-3 shrink-0" />
                        <span>Verified Sources ({msg.sources.length})</span>
                      </div>
                      <div className="space-y-1">
                        {msg.sources.map((src) => (
                          <div
                            key={src.id}
                            className="rounded-lg bg-black/30 border border-white/10 px-2.5 py-1.5 text-[11px]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <span className="font-medium text-zinc-200 break-words">
                                [{src.id}] {src.title}
                              </span>
                              <span className="font-mono text-emerald-300">
                                rel {src.relevance}
                              </span>
                            </div>
                            <p className="text-[10px] text-zinc-400 mt-0.5">
                              {src.category} • {src.sourceType}
                            </p>
                          </div>
                        ))}
                      </div>
                      <p className="text-[10px] text-zinc-500">
                        {msg.sources[0]?.disclaimer}
                      </p>
                    </div>
                  ) : null}

                  {/* Assistant Controls: Copy, Feedback, Regenerate */}
                  {!isUser ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-500">
                        <span>{formatTime(msg.createdAt)}</span>
                        {msg.detectedLanguage ? (
                          <span className="uppercase font-mono text-fuchsia-300/80">
                            • {msg.detectedLanguage}
                          </span>
                        ) : null}
                        {msg.effectiveMode ? (
                          <span className="capitalize">• {msg.effectiveMode}</span>
                        ) : null}
                        {msg.usage?.totalTokens ? (
                          <span className="font-mono">• {msg.usage.totalTokens} tok</span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              speakingMessageId === msg.id &&
                              (playbackStatus === 'playing' || playbackStatus === 'paused')
                            ) {
                              onStopSpeech();
                            } else {
                              void onSpeakText(msg.content, {
                                messageId: msg.id,
                                languageHint: msg.detectedLanguage,
                              });
                            }
                          }}
                          title={
                            speakingMessageId === msg.id && playbackStatus === 'playing'
                              ? 'Stop reading aloud'
                              : 'Read response aloud'
                          }
                          aria-label={
                            speakingMessageId === msg.id && playbackStatus === 'playing'
                              ? 'Stop reading aloud'
                              : 'Read response aloud'
                          }
                          className={`rounded-lg p-1.5 transition ${
                            speakingMessageId === msg.id && playbackStatus === 'playing'
                              ? 'bg-fuchsia-500/20 text-fuchsia-300 animate-pulse'
                              : 'text-zinc-400 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.content)}
                          aria-label={copiedId === msg.id ? 'Copied response' : 'Copy response'}
                          title="Copy response"
                          className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onFeedback(msg.id, 'up')}
                          aria-label="Mark response helpful"
                          aria-pressed={msg.feedback === 'up'}
                          title="Helpful response"
                          className={`min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg p-1.5 transition ${
                            msg.feedback === 'up'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'text-zinc-400 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onFeedback(msg.id, 'down')}
                          aria-label="Mark response unhelpful"
                          aria-pressed={msg.feedback === 'down'}
                          title="Needs improvement"
                          className={`min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg p-1.5 transition ${
                            msg.feedback === 'down'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'text-zinc-400 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                        </button>
                        {isLatestAssistant ? (
                          <button
                            type="button"
                            disabled={isSending}
                            onClick={() => void onRegenerate(msg.id)}
                            aria-label="Regenerate response"
                            title="Regenerate response"
                            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-zinc-300 hover:bg-white/10 hover:text-white transition disabled:opacity-50"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>Regenerate</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[10px] text-fuchsia-100/80 text-right">
                      {formatTime(msg.createdAt)}
                    </p>
                  )}

                  {/* Suggested Follow-up Questions */}
                  {!isUser &&
                  isLatestAssistant &&
                  msg.followUpSuggestions &&
                  msg.followUpSuggestions.length > 0 ? (
                    <div className="pt-2 space-y-1.5">
                      <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                        Suggested Follow-ups
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.followUpSuggestions.map((q) => (
                          <button
                            key={q}
                            type="button"
                            disabled={isSending}
                            onClick={() => void onSendMessage(q)}
                            className="min-h-[34px] rounded-lg border border-fuchsia-500/30 bg-fuchsia-500/10 px-2.5 py-1.5 text-left text-[11px] text-fuchsia-100 hover:bg-fuchsia-500/20 transition"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>

                {isUser ? (
                  <div
                    aria-hidden="true"
                    className="mt-0.5 flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 border border-white/15 text-zinc-100"
                  >
                    <User className="h-4 w-4" />
                  </div>
                ) : null}
              </div>
            );
          })
        )}

        {/* Typing Indicator */}
        {isSending ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-3 pl-1"
          >
            <div
              aria-hidden="true"
              className="flex h-7 w-7 items-center justify-center rounded-xl bg-violet-600/25 border border-violet-500/35 text-fuchsia-300"
            >
              <Bot className="h-3.5 w-3.5" />
            </div>
            <div className="inline-flex items-center gap-2 rounded-2xl border border-fuchsia-400/20 bg-gradient-to-r from-violet-950/50 to-fuchsia-950/30 backdrop-blur-md px-3.5 py-2 text-xs text-zinc-200 shadow-sm">
              <span className="flex gap-1" aria-hidden="true">
                <span className="h-1.5 w-1.5 rounded-full bg-fuchsia-400 animate-bounce motion-reduce:animate-none [animation-delay:-0.3s]" />
                <span className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-bounce motion-reduce:animate-none [animation-delay:-0.15s]" />
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-bounce motion-reduce:animate-none" />
              </span>
              <span>JD-AI is thinking &amp; retrieving verified context...</span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Honest Error / Retry + Pre-LLM RAG Diagnostic Card */}
      {error ? (
        <div className="mb-3 space-y-2.5">
          <ErrorBanner
            title="Backend Response"
            message={error}
            action={
              <div className="flex items-center gap-1.5">
                {lastFailedPrompt ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void onRetryLast()}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry
                  </Button>
                ) : null}
                <Button variant="ghost" size="sm" onClick={onDismissError}>
                  Dismiss
                </Button>
              </div>
            }
          />

          {lastRagPreview ? (
            <div className="rounded-xl border border-violet-500/30 bg-violet-950/20 p-3 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-violet-200">
                  Phase 4 Context &amp; RAG Diagnostic (Pre-LLM)
                </span>
              <div className="flex flex-wrap gap-1.5">
                  <Badge tone="purple">
                    lang: {lastRagPreview.detectedLanguage}
                    {lastRagPreview.languageSource === 'preserved_followup'
                      ? ' (preserved)'
                      : lastRagPreview.languageSource === 'manual'
                        ? ' (manual)'
                        : ''}
                  </Badge>
                  {lastRagPreview.isMixedLanguage ? (
                    <Badge tone="magenta">mixed</Badge>
                  ) : null}
                  <Badge tone="gold">intent: {lastRagPreview.intent}</Badge>
                  {lastRagPreview.activeTopic ? (
                    <Badge tone="magenta">topic: {lastRagPreview.activeTopic}</Badge>
                  ) : null}
                </div>
              </div>

              {lastRagPreview.resolvedQuery ? (
                <p className="text-[11px] text-zinc-400 break-words">
                  Resolved query: <span className="text-zinc-200">{lastRagPreview.resolvedQuery}</span>
                </p>
              ) : null}

              <p className="text-[11px] text-zinc-300">
                Retrieved <strong>{lastRagPreview.retrievedCount}</strong> verified public chunk(s).{' '}
                {lastRagPreview.blockedSummary.privateBlocked +
                  lastRagPreview.blockedSummary.unverifiedBlocked +
                  lastRagPreview.blockedSummary.outdatedBlocked >
                0 ? (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <ShieldAlert className="h-3 w-3" />
                    Blocked {lastRagPreview.blockedSummary.privateBlocked} private /{' '}
                    {lastRagPreview.blockedSummary.unverifiedBlocked} unverified /{' '}
                    {lastRagPreview.blockedSummary.outdatedBlocked} outdated.
                  </span>
                ) : null}
              </p>

              {lastPreLlmFollowUps.length > 0 ? (
                <div className="pt-1 flex flex-wrap gap-1.5">
                  {lastPreLlmFollowUps.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void onSendMessage(q)}
                      className="rounded-lg border border-fuchsia-500/30 bg-fuchsia-500/10 px-2.5 py-1 text-left text-[11px] text-fuchsia-200 hover:bg-fuchsia-500/20 transition"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Voice Error Banner with Text-Only Fallback */}
      {voiceError ? (
        <div className="mb-3">
          <ErrorBanner
            title="Voice Interaction"
            message={`${voiceError} You can continue seamlessly in Text-Only mode below.`}
            action={
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    onDismissVoiceError();
                    composerInputRef.current?.focus();
                  }}
                >
                  Text-Only Mode
                </Button>
                <Button variant="ghost" size="sm" onClick={onDismissVoiceError}>
                  Dismiss
                </Button>
              </div>
            }
          />
        </div>
      ) : null}

      {/* Voice Recording Live Status */}
      {recordingStatus === 'requesting_permission' ||
      recordingStatus === 'recording' ||
      recordingStatus === 'transcribing' ? (
        <div className="mb-3 rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-3 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-300 font-medium">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
              </span>
              {recordingStatus === 'recording' ? (
                <span aria-hidden="true" className="inline-flex items-end gap-0.5 h-3.5">
                  <span className="w-0.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="w-0.5 h-3.5 rounded-full bg-emerald-300 animate-pulse [animation-delay:120ms]" />
                  <span className="w-0.5 h-2 rounded-full bg-teal-300 animate-pulse [animation-delay:240ms]" />
                  <span className="w-0.5 h-3 rounded-full bg-emerald-400 animate-pulse [animation-delay:360ms]" />
                </span>
              ) : null}
              <span>
                {recordingStatus === 'requesting_permission'
                  ? 'Requesting microphone permission...'
                  : recordingStatus === 'transcribing'
                    ? 'Transcribing speech (transient, never retained)...'
                    : `Listening (${voiceSettings.speechLocale})... Speak naturally`}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {recordingStatus === 'recording' ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={onStopRecording}
                  className="min-h-[30px] text-[11px]"
                >
                  <Square className="h-3 w-3" />
                  Finish
                </Button>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onCancelRecording}
                className="min-h-[30px] text-[11px]"
              >
                <X className="h-3 w-3" />
                Cancel
              </Button>
            </div>
          </div>

          {interimTranscript ? (
            <p className="rounded-lg bg-black/35 px-3 py-2 text-zinc-200 italic break-words">
              &ldquo;{interimTranscript}&rdquo;
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Editable Transcription Preview Before Sending */}
      {recordingStatus === 'preview' ? (
        <div className="mb-3 rounded-xl border border-fuchsia-500/35 bg-fuchsia-950/20 p-3 text-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-fuchsia-200">
              <Edit3 className="h-3.5 w-3.5" />
              Review &amp; Edit Transcription ({voiceSettings.speechLocale})
            </span>
            <button
              type="button"
              onClick={onDiscardTranscriptPreview}
              aria-label="Discard transcription"
              className="text-zinc-400 hover:text-white p-1"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <textarea
            rows={2}
            value={transcriptPreview}
            onChange={(e) => onTranscriptPreviewChange(e.target.value)}
            aria-label="Transcription preview"
            className="w-full rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-xs sm:text-sm text-white focus:border-fuchsia-400 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onDiscardTranscriptPreview}
            >
              Discard
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void onStartRecording()}
            >
              <Mic className="h-3.5 w-3.5" />
              Re-record
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!transcriptPreview.trim() || isSending}
              onClick={() => void handleConfirmTranscriptSend()}
            >
              <Send className="h-3.5 w-3.5" />
              Confirm &amp; Send
            </Button>
          </div>
        </div>
      ) : null}

      {/* Message Input Composer (sticky & keyboard-safe on mobile) */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="sticky bottom-0 z-10 mt-2 flex items-center gap-1.5 sm:gap-2 rounded-2xl border border-white/15 bg-[#0c0c14]/95 backdrop-blur-xl p-1.5 sm:p-2 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-lg shadow-black/40 focus-within:border-fuchsia-400/60 transition"
      >
        <button
          type="button"
          onClick={() => {
            if (recordingStatus === 'recording') {
              onStopRecording();
            } else {
              void onStartRecording();
            }
          }}
          disabled={isSending || recordingStatus === 'transcribing'}
          aria-label={
            recordingStatus === 'recording'
              ? 'Stop voice recording'
              : 'Start voice input'
          }
          title={
            !sttSupported
              ? 'Voice recognition unavailable in this browser (click for details)'
              : recordingStatus === 'recording'
                ? 'Stop listening and preview text'
                : `Speak in ${voiceSettings.speechLocale}`
          }
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
            recordingStatus === 'recording'
              ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200 animate-pulse motion-reduce:animate-none shadow-md shadow-emerald-500/20'
              : !sttSupported
                ? 'border-amber-500/35 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                : 'border-white/15 bg-white/[0.06] text-zinc-100 hover:border-fuchsia-400/50 hover:bg-fuchsia-500/15 hover:text-fuchsia-200'
          }`}
        >
          {recordingStatus === 'recording' ? (
            <Square className="h-4 w-4" />
          ) : !sttSupported ? (
            <MicOff className="h-4 w-4" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
        </button>

        <input
          ref={composerInputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label="Message JD-AI"
          placeholder="Ask follow-ups or anything about Dhinesh..."
          className="min-w-0 min-h-[40px] flex-1 bg-transparent px-2 text-[15px] sm:text-sm text-white placeholder:text-zinc-400 focus:outline-none"
        />

        {isSending ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={onStopGeneration}
            aria-label="Stop AI generation"
            className="min-h-[40px] px-3 shrink-0"
          >
            <Square className="h-3.5 w-3.5" />
            <span>Stop</span>
          </Button>
        ) : (
          <Button
            type="submit"
            size="sm"
            disabled={!draft.trim()}
            aria-label="Send message"
            className="min-h-[40px] px-3.5 shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        )}
      </form>
    </Card>
  );
}
