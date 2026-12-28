import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AvatarAnimationState,
  ChatMessage,
  ChatResponse,
  ChatStatusResponse,
  PersonalityMode,
  SupportedLanguage,
} from '@jd-ai/shared';
import { ApiClientError, apiFetch } from '../../services/apiClient';

export interface ConversationThread {
  id: string;
  title: string;
  messages: ChatMessage[];
  mode: PersonalityMode;
  language: SupportedLanguage;
  updatedAt: string;
  backendConversationId?: string;
}

export interface UseChatModuleOptions {
  onAvatarStateChange?: (state: AvatarAnimationState) => void;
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
    updatedAt: new Date().toISOString(),
  };
}

export function useChatModule(options: UseChatModuleOptions = {}) {
  const { onAvatarStateChange } = options;

  const initialThread = useMemo(() => createEmptyThread(), []);
  const [threads, setThreads] = useState<ConversationThread[]>([initialThread]);
  const [activeThreadId, setActiveThreadId] = useState<string>(initialThread.id);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chatStatus, setChatStatus] = useState<ChatStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? threads[0] ?? initialThread,
    [activeThreadId, initialThread, threads]
  );

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const status = await apiFetch<ChatStatusResponse>('/api/chat/status');
      setChatStatus(status);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to reach JD-AI chat service.'
      );
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const setMode = useCallback(
    (mode: PersonalityMode) => {
      setThreads((prev) =>
        prev.map((t) => (t.id === activeThread.id ? { ...t, mode } : t))
      );
    },
    [activeThread.id]
  );

  const setLanguage = useCallback(
    (language: SupportedLanguage) => {
      setThreads((prev) =>
        prev.map((t) => (t.id === activeThread.id ? { ...t, language } : t))
      );
    },
    [activeThread.id]
  );

  const createNewChat = useCallback(() => {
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
    (threadId: string) => {
      setActiveThreadId(threadId);
      setError(null);
      onAvatarStateChange?.('idle');
    },
    [onAvatarStateChange]
  );

  const deleteThread = useCallback(
    (threadId: string) => {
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
      onAvatarStateChange?.('idle');
    },
    [activeThreadId, onAvatarStateChange]
  );

  const clearConversation = useCallback(() => {
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              title: 'New Conversation',
              messages: [],
              backendConversationId: undefined,
              updatedAt: new Date().toISOString(),
            }
          : t
      )
    );
    setError(null);
    onAvatarStateChange?.('idle');
  }, [activeThread.id, onAvatarStateChange]);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isSending) return;

      const targetId = activeThread.id;
      setError(null);

      const userMessage: ChatMessage = {
        id: crypto.randomUUID(),
        conversationId: activeThread.backendConversationId ?? targetId,
        role: 'user',
        content: text,
        createdAt: new Date().toISOString(),
      };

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
      onAvatarStateChange?.('thinking');

      try {
        const response = await apiFetch<ChatResponse>('/api/chat', {
          method: 'POST',
          body: JSON.stringify({
            message: text,
            conversationId: activeThread.backendConversationId,
            mode: activeThread.mode,
            language: activeThread.language,
          }),
        });

        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetId
              ? {
                  ...t,
                  backendConversationId: response.conversationId,
                  messages: [...t.messages, response.message],
                  updatedAt: new Date().toISOString(),
                }
              : t
          )
        );
        onAvatarStateChange?.('speaking');
      } catch (err) {
        const message =
          err instanceof ApiClientError
            ? err.message
            : 'Unable to process chat request.';
        setError(message);
        onAvatarStateChange?.('idle');
      } finally {
        setIsSending(false);
      }
    },
    [activeThread, isSending, onAvatarStateChange]
  );

  return {
    threads,
    activeThreadId: activeThread.id,
    messages: activeThread.messages,
    mode: activeThread.mode,
    language: activeThread.language,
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
    refreshStatus,
    dismissError: () => setError(null),
  };
}
