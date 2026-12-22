import { useCallback, useEffect, useState } from 'react';
import type {
  AvatarAnimationState,
  ChatMessage,
  ChatResponse,
  ChatStatusResponse,
  PersonalityMode,
  SupportedLanguage,
} from '@jd-ai/shared';
import { ApiClientError, apiFetch } from '../../services/apiClient';

export interface UseChatModuleOptions {
  onAvatarStateChange?: (state: AvatarAnimationState) => void;
}

export function useChatModule(options: UseChatModuleOptions = {}) {
  const { onAvatarStateChange } = options;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [mode, setMode] = useState<PersonalityMode>('auto');
  const [language, setLanguage] = useState<SupportedLanguage>('auto');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chatStatus, setChatStatus] = useState<ChatStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);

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

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isSending) return;

      setError(null);
      const userMessage: ChatMessage = {
        id: crypto.randomUUID(),
        conversationId: conversationId ?? 'pending-session',
        role: 'user',
        content: text,
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, userMessage]);
      setIsSending(true);
      onAvatarStateChange?.('thinking');

      try {
        const response = await apiFetch<ChatResponse>('/api/chat', {
          method: 'POST',
          body: JSON.stringify({
            message: text,
            conversationId,
            mode,
            language,
          }),
        });

        setConversationId(response.conversationId);
        setMessages((prev) => [...prev, response.message]);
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
    [conversationId, isSending, language, mode, onAvatarStateChange]
  );

  const clearConversation = useCallback(() => {
    setMessages([]);
    setConversationId(undefined);
    setError(null);
    onAvatarStateChange?.('idle');
  }, [onAvatarStateChange]);

  return {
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
    refreshStatus,
    dismissError: () => setError(null),
  };
}
