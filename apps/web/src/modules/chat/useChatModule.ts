import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BUILTIN_LANGUAGES,
  type AvatarAnimationState,
  type ChatMessage,
  type ChatResponse,
  type ChatStatusResponse,
  type ChatStreamEvent,
  type Conversation,
  type ConversationDetail,
  type LanguageOption,
  type MessageFeedback,
  type PersonalityMode,
  type RagDiagnostics,
  type SupportedLanguage,
  type VisitorMemoryProfile,
} from '@jd-ai/shared';
import { buildApiUrl } from '../../config/env';
import { ApiClientError, apiFetch } from '../../services/apiClient';

export interface ConversationThread {
  id: string;
  title: string;
  messages: ChatMessage[];
  mode: PersonalityMode;
  language: SupportedLanguage;
  summary?: string | null;
  activeTopic?: string | null;
  memoryEnabled?: boolean;
  updatedAt: string;
  backendConversationId?: string;
}

export interface UseChatModuleOptions {
  onAvatarStateChange?: (state: AvatarAnimationState) => void;
  onAssistantMessageComplete?: (message: ChatMessage) => void;
}

const SESSION_STORAGE_KEY = 'jd_ai_visitor_session_id';

function getOrCreateSessionId(): string {
  try {
    const existing = localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing) return existing;
    const created = crypto.randomUUID();
    localStorage.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return 'default-visitor-session';
  }
}

function createEmptyThread(
  mode: PersonalityMode = 'auto',
  language: SupportedLanguage = 'auto'
): ConversationThread {
  return {
    id: crypto.randomUUID(),
    title: 'New Conversation',
    messages: [],
    mode,
    language,
    summary: null,
    activeTopic: null,
    memoryEnabled: true,
    updatedAt: new Date().toISOString(),
  };
}

export function useChatModule(options: UseChatModuleOptions = {}) {
  const { onAvatarStateChange, onAssistantMessageComplete } = options;

  const sessionId = useMemo(() => getOrCreateSessionId(), []);
  const initialThread = useMemo(() => createEmptyThread(), []);
  const [threads, setThreads] = useState<ConversationThread[]>([initialThread]);
  const [activeThreadId, setActiveThreadId] = useState<string>(initialThread.id);
  const [conversationSearch, setConversationSearch] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [lastRagPreview, setLastRagPreview] = useState<RagDiagnostics | null>(null);
  const [lastPreLlmFollowUps, setLastPreLlmFollowUps] = useState<string[]>([]);
  const [chatStatus, setChatStatus] = useState<ChatStatusResponse | null>(null);
  const [supportedLanguages, setSupportedLanguages] =
    useState<LanguageOption[]>(BUILTIN_LANGUAGES);
  const [statusLoading, setStatusLoading] = useState(true);
  const [visitorMemory, setVisitorMemory] = useState<VisitorMemoryProfile | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? threads[0] ?? initialThread,
    [activeThreadId, initialThread, threads]
  );

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const status = await apiFetch<ChatStatusResponse>('/api/chat/status');
      setChatStatus(status);
      if (status.supportedLanguages && status.supportedLanguages.length > 0) {
        setSupportedLanguages(status.supportedLanguages);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to reach JD-AI chat service.'
      );
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const refreshConversations = useCallback(
    async (query?: string) => {
      try {
        const qs = new URLSearchParams({ sessionId });
        if (query?.trim()) qs.set('q', query.trim());
        const res = await apiFetch<{ conversations?: Conversation[] }>(
          `/api/chat/conversations?${qs.toString()}`
        );
        const safeConversations = Array.isArray(res?.conversations)
          ? res.conversations
          : [];

        setThreads((prev) => {
          const emptyLocal = prev.filter(
            (t) => !t.backendConversationId && t.messages.length === 0
          );
          const localOnlyNonEmpty = prev.filter(
            (t) => !t.backendConversationId && t.messages.length > 0
          );
          const persisted: ConversationThread[] = safeConversations.map((c) => {
            const existing = prev.find((p) => p.backendConversationId === c.id);
            return {
              id: existing?.id ?? c.id,
              backendConversationId: c.id,
              title: c.title,
              messages: existing?.messages ?? [],
              mode: c.personalityMode,
              language: c.language,
              summary: c.summary ?? null,
              activeTopic: c.activeTopic ?? null,
              memoryEnabled: c.memoryEnabled ?? true,
              updatedAt: c.updatedAt,
            };
          });

          const merged = [...emptyLocal, ...localOnlyNonEmpty, ...persisted];
          return merged.length > 0 ? merged : [createEmptyThread()];
        });
      } catch {
        // offline/startup tolerance
      }
    },
    [sessionId]
  );

  const refreshVisitorMemory = useCallback(async () => {
    try {
      const res = await apiFetch<{ memory: VisitorMemoryProfile }>(
        `/api/chat/memory/${encodeURIComponent(sessionId)}`
      );
      setVisitorMemory(res.memory);
    } catch {
      // ignore
    }
  }, [sessionId]);

  useEffect(() => {
    void refreshStatus();
    void refreshConversations();
    void refreshVisitorMemory();
  }, [refreshConversations, refreshStatus, refreshVisitorMemory]);

  const setMode = useCallback(
    (mode: PersonalityMode) => {
      setThreads((prev) =>
        prev.map((t) => (t.id === activeThread.id ? { ...t, mode } : t))
      );
      if (activeThread.backendConversationId) {
        void apiFetch(`/api/chat/conversations/${activeThread.backendConversationId}`, {
          method: 'PATCH',
          body: JSON.stringify({ personalityMode: mode, sessionId }),
        }).catch(() => undefined);
      }
    },
    [activeThread.backendConversationId, activeThread.id, sessionId]
  );

  const setLanguage = useCallback(
    (language: SupportedLanguage) => {
      setThreads((prev) =>
        prev.map((t) => (t.id === activeThread.id ? { ...t, language } : t))
      );
      if (activeThread.backendConversationId) {
        void apiFetch(`/api/chat/conversations/${activeThread.backendConversationId}`, {
          method: 'PATCH',
          body: JSON.stringify({ language, sessionId }),
        }).catch(() => undefined);
      }
    },
    [activeThread.backendConversationId, activeThread.id, sessionId]
  );

  const toggleConversationMemory = useCallback(async () => {
    const nextVal = activeThread.memoryEnabled === false;
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id ? { ...t, memoryEnabled: nextVal } : t
      )
    );
    if (activeThread.backendConversationId) {
      try {
        await apiFetch(
          `/api/chat/conversations/${activeThread.backendConversationId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ memoryEnabled: nextVal, sessionId }),
          }
        );
      } catch {
        // ignore
      }
    }
  }, [activeThread.backendConversationId, activeThread.id, activeThread.memoryEnabled, sessionId]);

  const createNewChat = useCallback(() => {
    setLastRagPreview(null);
    setLastPreLlmFollowUps([]);
    setLastFailedPrompt(null);
    const existingEmpty = threads.find((t) => t.messages.length === 0);
    if (existingEmpty) {
      setActiveThreadId(existingEmpty.id);
      setError(null);
      onAvatarStateChange?.('idle');
      return;
    }

    const next = createEmptyThread(activeThread.mode, activeThread.language);
    setThreads((prev) => [next, ...prev]);
    setActiveThreadId(next.id);
    setError(null);
    onAvatarStateChange?.('idle');
  }, [activeThread.language, activeThread.mode, onAvatarStateChange, threads]);

  const selectThread = useCallback(
    async (threadId: string) => {
      setActiveThreadId(threadId);
      setError(null);
      setLastFailedPrompt(null);
      setLastRagPreview(null);
      setLastPreLlmFollowUps([]);
      onAvatarStateChange?.('idle');

      const found = threads.find((t) => t.id === threadId);
      if (found?.backendConversationId) {
        try {
          const detail = await apiFetch<ConversationDetail>(
            `/api/chat/conversations/${found.backendConversationId}?sessionId=${encodeURIComponent(sessionId)}`
          );
          setThreads((prev) =>
            prev.map((t) =>
              t.id === threadId
                ? {
                    ...t,
                    title: detail.conversation.title,
                    summary: detail.conversation.summary ?? null,
                    activeTopic: detail.conversation.activeTopic ?? null,
                    memoryEnabled: detail.conversation.memoryEnabled ?? true,
                    messages: detail.messages,
                  }
                : t
            )
          );
        } catch {
          // ignore
        }
      }
    },
    [onAvatarStateChange, sessionId, threads]
  );

  const renameThread = useCallback(
    async (threadId: string, newTitle: string) => {
      const clean = newTitle.trim();
      if (!clean) return;
      const target = threads.find((t) => t.id === threadId);
      setThreads((prev) =>
        prev.map((t) => (t.id === threadId ? { ...t, title: clean } : t))
      );
      if (target?.backendConversationId) {
        try {
          await apiFetch(`/api/chat/conversations/${target.backendConversationId}`, {
            method: 'PATCH',
            body: JSON.stringify({ title: clean, sessionId }),
          });
        } catch {
          // ignore
        }
      }
    },
    [sessionId, threads]
  );

  const deleteThread = useCallback(
    (threadId: string) => {
      const target = threads.find((t) => t.id === threadId);
      if (target?.backendConversationId) {
        void apiFetch(
          `/api/chat/conversations/${target.backendConversationId}?sessionId=${encodeURIComponent(sessionId)}`,
          { method: 'DELETE' }
        ).catch(() => undefined);
      }

      setThreads((prev) => {
        const remaining = prev.filter((t) => t.id !== threadId);
        if (remaining.length === 0) {
          const fresh = createEmptyThread();
          setActiveThreadId(fresh.id);
          return [fresh];
        }
        if (activeThreadId === threadId) {
          setActiveThreadId(remaining[0]!.id);
        }
        return remaining;
      });
      setError(null);
      setLastFailedPrompt(null);
      setLastRagPreview(null);
      setLastPreLlmFollowUps([]);
      onAvatarStateChange?.('idle');
    },
    [activeThreadId, onAvatarStateChange, sessionId, threads]
  );

  const clearConversation = useCallback(async () => {
    const targetId = activeThread.id;
    const backendId = activeThread.backendConversationId;

    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetId
          ? {
              ...t,
              title: 'New Conversation',
              messages: [],
              summary: null,
              activeTopic: null,
              updatedAt: new Date().toISOString(),
            }
          : t
      )
    );
    setError(null);
    setLastFailedPrompt(null);
    setLastRagPreview(null);
    setLastPreLlmFollowUps([]);
    onAvatarStateChange?.('idle');

    if (backendId) {
      try {
        await apiFetch(
          `/api/chat/conversations/${backendId}/clear?sessionId=${encodeURIComponent(sessionId)}`,
          { method: 'POST', body: JSON.stringify({ sessionId }) }
        );
      } catch {
        // ignore
      }
    }
  }, [activeThread.backendConversationId, activeThread.id, onAvatarStateChange, sessionId]);

  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsSending(false);
    setIsStreaming(false);
    onAvatarStateChange?.('idle');
  }, [onAvatarStateChange]);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isSending) return;

      const targetId = activeThread.id;
      setError(null);
      setLastFailedPrompt(null);
      setLastRagPreview(null);
      setLastPreLlmFollowUps([]);

      const userMessage: ChatMessage = {
        id: crypto.randomUUID(),
        conversationId: activeThread.backendConversationId ?? targetId,
        role: 'user',
        content: text,
        createdAt: new Date().toISOString(),
      };

      const draftAssistantId = crypto.randomUUID();

      setThreads((prev) =>
        prev.map((t) => {
          if (t.id !== targetId) return t;
          const isFirst = t.messages.length === 0;
          return {
            ...t,
            title: isFirst
              ? text.length > 36
                ? `${text.slice(0, 36)}...`
                : text
              : t.title,
            messages: [...t.messages, userMessage],
            updatedAt: new Date().toISOString(),
          };
        })
      );

      setIsSending(true);
      setIsStreaming(true);
      onAvatarStateChange?.('thinking');

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const res = await fetch(buildApiUrl('/api/chat/stream'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            conversationId: activeThread.backendConversationId,
            sessionId,
            mode: activeThread.mode,
            language: activeThread.language,
          }),
          signal: controller.signal,
        });

        const streamContentType = res.headers.get('content-type') ?? '';
        if (!res.ok || !res.body || !streamContentType.includes('text/event-stream')) {
          throw new ApiClientError(`Stream request failed (${res.status}).`, res.status);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let draftInserted = false;
        let receivedDone = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';

          for (const block of blocks) {
            const dataLine = block
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (!dataLine) continue;

            const evt = JSON.parse(dataLine.slice(5).trim()) as ChatStreamEvent;

            if (evt.type === 'meta') {
              setLastRagPreview(evt.ragDiagnostics);
            } else if (evt.type === 'delta') {
              onAvatarStateChange?.('speaking');
              setThreads((prev) =>
                prev.map((t) => {
                  if (t.id !== targetId) return t;
                  if (!draftInserted) {
                    draftInserted = true;
                    return {
                      ...t,
                      messages: [
                        ...t.messages,
                        {
                          id: draftAssistantId,
                          conversationId: t.backendConversationId ?? targetId,
                          role: 'assistant',
                          content: evt.text,
                          createdAt: new Date().toISOString(),
                        },
                      ],
                    };
                  }
                  return {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id === draftAssistantId
                        ? { ...m, content: m.content + evt.text }
                        : m
                    ),
                  };
                })
              );
            } else if (evt.type === 'done') {
              receivedDone = true;
              const finalResp = evt.response;
              setLastRagPreview(null);
              setThreads((prev) =>
                prev.map((t) => {
                  if (t.id !== targetId) return t;
                  const withoutDraft = t.messages.filter(
                    (m) => m.id !== draftAssistantId
                  );
                  return {
                    ...t,
                    backendConversationId: finalResp.conversationId,
                    summary: finalResp.conversation.summary ?? null,
                    activeTopic: finalResp.conversation.activeTopic ?? null,
                    messages: [...withoutDraft, finalResp.message],
                    updatedAt: finalResp.conversation.updatedAt,
                  };
                })
              );
              onAvatarStateChange?.('speaking');
              onAssistantMessageComplete?.(finalResp.message);
              void refreshStatus();
              void refreshVisitorMemory();
            } else if (evt.type === 'error') {
              const details = evt.details as
                | {
                    ragDiagnostics?: RagDiagnostics;
                    followUpSuggestions?: string[];
                  }
                | undefined;
              if (details?.ragDiagnostics) setLastRagPreview(details.ragDiagnostics);
              if (details?.followUpSuggestions) {
                setLastPreLlmFollowUps(details.followUpSuggestions);
              }
              setLastFailedPrompt(text);
              throw new ApiClientError(evt.message, evt.statusCode, evt.code, evt.details);
            }
          }
        }

        if (!receivedDone && !controller.signal.aborted) {
          throw new ApiClientError('Stream ended unexpectedly.', 502, 'STREAM_INCOMPLETE');
        }
      } catch (err) {
        if (controller.signal.aborted) {
          setError('Response generation stopped.');
        } else if (err instanceof ApiClientError) {
          setError(err.message);
          setLastFailedPrompt(text);
        } else {
          setError('Unable to process chat request.');
          setLastFailedPrompt(text);
        }
        onAvatarStateChange?.('idle');
      } finally {
        abortControllerRef.current = null;
        setIsSending(false);
        setIsStreaming(false);
      }
    },
    [
      activeThread.backendConversationId,
      activeThread.id,
      activeThread.language,
      activeThread.mode,
      isSending,
      onAssistantMessageComplete,
      onAvatarStateChange,
      refreshStatus,
      refreshVisitorMemory,
      sessionId,
    ]
  );

  const retryLastMessage = useCallback(async () => {
    if (!lastFailedPrompt || isSending) return;
    const prompt = lastFailedPrompt;
    // Remove duplicate trailing failed user message so retry stays tidy
    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== activeThread.id) return t;
        const last = t.messages[t.messages.length - 1];
        if (last?.role === 'user' && last.content === prompt) {
          return { ...t, messages: t.messages.slice(0, -1) };
        }
        return t;
      })
    );
    await sendMessage(prompt);
  }, [activeThread.id, isSending, lastFailedPrompt, sendMessage]);

  const regenerateResponse = useCallback(
    async (assistantMessageId?: string) => {
      if (!activeThread.backendConversationId || isSending) return;
      setIsSending(true);
      setError(null);
      onAvatarStateChange?.('thinking');

      try {
        const res = await apiFetch<ChatResponse>('/api/chat/regenerate', {
          method: 'POST',
          body: JSON.stringify({
            conversationId: activeThread.backendConversationId,
            assistantMessageId,
            sessionId,
            mode: activeThread.mode,
            language: activeThread.language,
          }),
        });

        setThreads((prev) =>
          prev.map((t) =>
            t.id === activeThread.id
              ? {
                  ...t,
                  summary: res.conversation.summary ?? null,
                  activeTopic: res.conversation.activeTopic ?? null,
                  messages: [...t.messages, res.message],
                  updatedAt: res.conversation.updatedAt,
                }
              : t
          )
        );
        onAvatarStateChange?.('speaking');
        onAssistantMessageComplete?.(res.message);
        void refreshStatus();
      } catch (err) {
        if (err instanceof ApiClientError) {
          setError(err.message);
        } else {
          setError('Failed to regenerate response.');
        }
        onAvatarStateChange?.('idle');
      } finally {
        setIsSending(false);
      }
    },
    [
      activeThread.backendConversationId,
      activeThread.id,
      activeThread.language,
      activeThread.mode,
      isSending,
      onAssistantMessageComplete,
      onAvatarStateChange,
      refreshStatus,
      sessionId,
    ]
  );

  const submitMessageFeedback = useCallback(
    async (messageId: string, feedback: MessageFeedback) => {
      const targetMsg = activeThread.messages.find((m) => m.id === messageId);
      const nextFeedback: MessageFeedback | null =
        targetMsg?.feedback === feedback ? null : feedback;

      setThreads((prev) =>
        prev.map((t) =>
          t.id === activeThread.id
            ? {
                ...t,
                messages: t.messages.map((m) =>
                  m.id === messageId ? { ...m, feedback: nextFeedback } : m
                ),
              }
            : t
        )
      );

      if (activeThread.backendConversationId) {
        try {
          await apiFetch(
            `/api/chat/conversations/${activeThread.backendConversationId}/messages/${messageId}/feedback`,
            {
              method: 'PATCH',
              body: JSON.stringify({ feedback: nextFeedback, sessionId }),
            }
          );
        } catch {
          // ignore
        }
      }
    },
    [activeThread.backendConversationId, activeThread.id, activeThread.messages, sessionId]
  );

  const updateVisitorMemoryPreferences = useCallback(
    async (
      patch: Partial<
        Pick<
          VisitorMemoryProfile,
          'allowLongTermMemory' | 'preferredMode' | 'preferredLanguage' | 'notes'
        >
      >
    ) => {
      const res = await apiFetch<{ memory: VisitorMemoryProfile }>(
        `/api/chat/memory/${encodeURIComponent(sessionId)}`,
        {
          method: 'PUT',
          body: JSON.stringify(patch),
        }
      );
      setVisitorMemory(res.memory);
      return res.memory;
    },
    [sessionId]
  );

  const clearVisitorMemory = useCallback(async () => {
    const res = await apiFetch<{ memory: VisitorMemoryProfile }>(
      `/api/chat/memory/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' }
    );
    setVisitorMemory(res.memory);
    return res.memory;
  }, [sessionId]);

  const filteredThreads = useMemo(() => {
    const q = conversationSearch.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter((t) => {
      const msgText = t.messages.map((m) => m.content).join(' ');
      return `${t.title} ${t.summary ?? ''} ${t.activeTopic ?? ''} ${msgText}`
        .toLowerCase()
        .includes(q);
    });
  }, [conversationSearch, threads]);

  return {
    sessionId,
    threads: filteredThreads,
    allThreadCount: threads.length,
    activeThread,
    activeThreadId: activeThread.id,
    messages: activeThread.messages,
    mode: activeThread.mode,
    language: activeThread.language,
    conversationSearch,
    setConversationSearch,
    isSending,
    isStreaming,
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
    refreshStatus,
    refreshConversations,
    updateVisitorMemoryPreferences,
    clearVisitorMemory,
    dismissError: () => {
      setError(null);
      setLastFailedPrompt(null);
      setLastRagPreview(null);
      setLastPreLlmFollowUps([]);
    },
  };
}
