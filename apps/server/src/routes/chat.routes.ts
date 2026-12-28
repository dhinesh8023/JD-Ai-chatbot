import { Router } from 'express';
import { z } from 'zod';
import type { ChatStatusResponse } from '@jd-ai/shared';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import { getAIStatus, getTokenTelemetry } from '../services/ai.service.js';
import { getConversationStore } from '../services/conversation-store.js';
import { createEmbeddingService } from '../services/document-pipeline.service.js';
import { getKnowledgeStore } from '../services/knowledge-store.js';
import { executeRagChat, prepareRagContext } from '../services/rag.service.js';

export const chatRouter = Router();

const chatRequestSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty.').max(4000),
  conversationId: z.string().uuid().optional(),
  sessionId: z.string().max(128).optional(),
  mode: z.enum(['auto', 'personal', 'professional']).default('auto'),
  language: z.enum(['auto', 'en', 'ta', 'thanglish', 'hi']).default('auto'),
});

chatRouter.get('/status', (_req, res) => {
  const aiStatus = getAIStatus();
  const embeddingInfo = createEmbeddingService().getActiveProviderInfo();
  const store = getKnowledgeStore();

  const payload: ChatStatusResponse = {
    ready: aiStatus.configured,
    phase: 'Phase 3 — Intelligence & RAG Engine',
    activeProvider: aiStatus.activeProvider,
    activeModel: aiStatus.activeModel,
    ragEnabled: true,
    storageBackend: store.backendName,
    embeddingProvider: embeddingInfo.provider,
    tokenTelemetry: getTokenTelemetry(),
    message: aiStatus.details,
  };
  res.status(200).json(payload);
});

chatRouter.get('/conversations', async (_req, res, next) => {
  try {
    const store = getConversationStore();
    const conversations = await store.listConversations(40);
    res.status(200).json({ conversations, backend: store.backendName });
  } catch (err) {
    next(err);
  }
});

chatRouter.get('/conversations/:id', async (req, res, next) => {
  try {
    const store = getConversationStore();
    const detail = await store.getConversation(String(req.params.id));
    if (!detail) {
      throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
    }
    res.status(200).json(detail);
  } catch (err) {
    next(err);
  }
});

chatRouter.delete('/conversations/:id', async (req, res, next) => {
  try {
    const store = getConversationStore();
    const deleted = await store.deleteConversation(String(req.params.id));
    if (!deleted) {
      throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
    }
    res.status(200).json({ deleted: true, id: String(req.params.id) });
  } catch (err) {
    next(err);
  }
});

/**
 * Runs the 12-step RAG retrieval, language/intent detection, verification filtering,
 * conflict detection, and prompt construction pipeline for inspection & evaluation.
 */
chatRouter.post(
  '/evaluate-rag',
  validateBody(chatRequestSchema),
  async (req, res, next) => {
    try {
      const { message, conversationId, mode, language } = req.body as z.infer<
        typeof chatRequestSchema
      >;
      const convStore = getConversationStore();
      const detail = conversationId
        ? await convStore.getConversation(conversationId)
        : null;

      const result = await prepareRagContext({
        message,
        mode,
        language,
        history: detail?.messages.slice(-8) ?? [],
      });

      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

chatRouter.post('/', validateBody(chatRequestSchema), async (req, res, next) => {
  try {
    const { message, conversationId, mode, language } = req.body as z.infer<
      typeof chatRequestSchema
    >;
    const response = await executeRagChat({
      message,
      conversationId,
      mode,
      language,
    });
    res.status(200).json(response);
  } catch (err) {
    next(err);
  }
});
