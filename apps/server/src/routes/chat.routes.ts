import { Router } from 'express';
import { z } from 'zod';
import type { ChatStatusResponse, ChatStreamEvent } from '@jd-ai/shared';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import { paginateArray, parsePaginationQuery } from '../utils/pagination.js';
import {
  getAIStatus,
  getTokenTelemetry,
  validateGeminiIntegration,
} from '../services/ai.service.js';
import { getConversationStore } from '../services/conversation-store.js';
import { createEmbeddingService } from '../services/document-pipeline.service.js';
import { getKnowledgeStore } from '../services/knowledge-store.js';
import {
  executeRagChat,
  executeRagChatStream,
  prepareRagContext,
  regenerateRagReply,
} from '../services/rag.service.js';

export const chatRouter = Router();

const allowedLanguageIds = new Set(env.supportedLanguages.map((l) => l.id));
const languageSchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .refine((val) => allowedLanguageIds.has(val), {
    message: 'Unsupported language code.',
  });

const chatRequestSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty.').max(4000),
  conversationId: z.string().uuid().optional(),
  sessionId: z.string().trim().min(1).max(128).optional(),
  mode: z.enum(['auto', 'personal', 'professional']).default('auto'),
  language: languageSchema.default('auto'),
});

const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(160).optional().default('New Conversation'),
  sessionId: z.string().trim().min(1).max(128).optional(),
  mode: z.enum(['auto', 'personal', 'professional']).optional().default('auto'),
  language: languageSchema.optional().default('auto'),
  memoryEnabled: z.boolean().optional().default(true),
});

const updateConversationSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  memoryEnabled: z.boolean().optional(),
  personalityMode: z.enum(['auto', 'personal', 'professional']).optional(),
  language: languageSchema.optional(),
  sessionId: z.string().trim().min(1).max(128).optional(),
});

const feedbackSchema = z.object({
  feedback: z.enum(['up', 'down']).nullable(),
  sessionId: z.string().trim().min(1).max(128).optional(),
});

const regenerateSchema = z.object({
  conversationId: z.string().uuid(),
  assistantMessageId: z.string().uuid().optional(),
  sessionId: z.string().trim().min(1).max(128).optional(),
  mode: z.enum(['auto', 'personal', 'professional']).optional(),
  language: languageSchema.optional(),
});

const memoryUpdateSchema = z.object({
  preferredMode: z.enum(['auto', 'personal', 'professional']).optional(),
  preferredLanguage: languageSchema.optional(),
  allowLongTermMemory: z.boolean().optional(),
  rememberedTopics: z.array(z.string().trim().max(120)).max(20).optional(),
  notes: z.array(z.string().trim().max(240)).max(20).optional(),
});

chatRouter.get('/languages', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
  res.status(200).json({ languages: env.supportedLanguages });
});

chatRouter.get('/status', (_req, res) => {
  const aiStatus = getAIStatus();
  const embeddingInfo = createEmbeddingService().getActiveProviderInfo();
  const store = getKnowledgeStore();

  const payload: ChatStatusResponse = {
    ready: aiStatus.configured,
    phase: 'Phase 9 — Security & Performance Optimization',
    activeProvider: aiStatus.activeProvider,
    activeModel: aiStatus.activeModel,
    ragEnabled: true,
    streamingSupported: true,
    storageBackend: store.backendName,
    embeddingProvider: embeddingInfo.provider,
    supportedLanguages: env.supportedLanguages,
    tokenTelemetry: getTokenTelemetry(),
    message: aiStatus.details,
  };
  res.status(200).json(payload);
});

chatRouter.get('/validate', async (_req, res, next) => {
  try {
    const validation = await validateGeminiIntegration(false);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json(validation);
  } catch (err) {
    next(err);
  }
});

chatRouter.get('/conversations', async (req, res, next) => {
  try {
    const store = getConversationStore();
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const sessionId =
      typeof req.query.sessionId === 'string' ? req.query.sessionId : undefined;
    const { page, limit } = parsePaginationQuery(
      req.query as Record<string, unknown>,
      40,
      100
    );
    const allConversations = await store.listConversations({ q, sessionId, limit: 500 });
    const paginated = paginateArray(allConversations, page, limit);
    res.status(200).json({
      conversations: paginated.items,
      pagination: paginated.pagination,
      backend: store.backendName,
    });
  } catch (err) {
    next(err);
  }
});

chatRouter.post(
  '/conversations',
  validateBody(createConversationSchema),
  async (req, res, next) => {
    try {
      const store = getConversationStore();
      const body = req.body as z.infer<typeof createConversationSchema>;
      const conversation = await store.ensureConversation({
        sessionId: body.sessionId,
        title: body.title,
        mode: body.mode,
        language: body.language,
        memoryEnabled: body.memoryEnabled,
      });
      res.status(201).json({ conversation });
    } catch (err) {
      next(err);
    }
  }
);

chatRouter.get('/conversations/:id', async (req, res, next) => {
  try {
    const store = getConversationStore();
    const sessionId =
      typeof req.query.sessionId === 'string' ? req.query.sessionId : undefined;
    const detail = await store.getConversation(String(req.params.id), sessionId);
    if (!detail) {
      throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
    }
    const { page, limit } = parsePaginationQuery(
      req.query as Record<string, unknown>,
      200,
      500
    );
    const paginated = paginateArray(detail.messages, page, limit);
    res.status(200).json({
      conversation: detail.conversation,
      messages: paginated.items,
      pagination: paginated.pagination,
    });
  } catch (err) {
    next(err);
  }
});

chatRouter.patch(
  '/conversations/:id',
  validateBody(updateConversationSchema),
  async (req, res, next) => {
    try {
      const store = getConversationStore();
      const body = req.body as z.infer<typeof updateConversationSchema>;
      const updated = await store.updateConversationMeta(
        String(req.params.id),
        {
          title: body.title,
          memoryEnabled: body.memoryEnabled,
          personalityMode: body.personalityMode,
          language: body.language,
        },
        body.sessionId
      );
      if (!updated) {
        throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
      }
      res.status(200).json({ conversation: updated });
    } catch (err) {
      next(err);
    }
  }
);

chatRouter.post('/conversations/:id/clear', async (req, res, next) => {
  try {
    const store = getConversationStore();
    const sessionId =
      typeof req.query.sessionId === 'string'
        ? req.query.sessionId
        : typeof req.body?.sessionId === 'string'
          ? req.body.sessionId
          : undefined;
    const cleared = await store.clearConversation(String(req.params.id), sessionId);
    if (!cleared) {
      throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
    }
    res.status(200).json({ conversation: cleared });
  } catch (err) {
    next(err);
  }
});

chatRouter.delete('/conversations/:id', async (req, res, next) => {
  try {
    const store = getConversationStore();
    const sessionId =
      typeof req.query.sessionId === 'string' ? req.query.sessionId : undefined;
    const deleted = await store.deleteConversation(String(req.params.id), sessionId);
    if (!deleted) {
      throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
    }
    res.status(200).json({ deleted: true, id: String(req.params.id) });
  } catch (err) {
    next(err);
  }
});

chatRouter.patch(
  '/conversations/:id/messages/:messageId/feedback',
  validateBody(feedbackSchema),
  async (req, res, next) => {
    try {
      const store = getConversationStore();
      const body = req.body as z.infer<typeof feedbackSchema>;
      const updated = await store.setMessageFeedback(
        String(req.params.id),
        String(req.params.messageId),
        body.feedback,
        body.sessionId
      );
      if (!updated) {
        throw new AppError('Message not found.', 404, 'MESSAGE_NOT_FOUND');
      }
      res.status(200).json({ message: updated });
    } catch (err) {
      next(err);
    }
  }
);

chatRouter.get('/memory/:sessionId', async (req, res, next) => {
  try {
    const store = getConversationStore();
    const memory = await store.getVisitorMemory(String(req.params.sessionId));
    res.status(200).json({ memory });
  } catch (err) {
    next(err);
  }
});

chatRouter.put(
  '/memory/:sessionId',
  validateBody(memoryUpdateSchema),
  async (req, res, next) => {
    try {
      const store = getConversationStore();
      const memory = await store.updateVisitorMemory(
        String(req.params.sessionId),
        req.body
      );
      res.status(200).json({ memory });
    } catch (err) {
      next(err);
    }
  }
);

chatRouter.delete('/memory/:sessionId', async (req, res, next) => {
  try {
    const store = getConversationStore();
    const memory = await store.clearVisitorMemory(String(req.params.sessionId));
    res.status(200).json({ cleared: true, memory });
  } catch (err) {
    next(err);
  }
});

chatRouter.post(
  '/evaluate-rag',
  validateBody(chatRequestSchema),
  async (req, res, next) => {
    try {
      const { message, conversationId, sessionId, mode, language } = req.body as z.infer<
        typeof chatRequestSchema
      >;
      const convStore = getConversationStore();
      const detail = conversationId
        ? await convStore.getConversation(conversationId, sessionId)
        : null;
      const visitorMemory = sessionId
        ? await convStore.getVisitorMemory(sessionId)
        : null;

      const result = await prepareRagContext({
        message,
        mode,
        language,
        history: detail?.messages.slice(-8) ?? [],
        priorTopic: detail?.conversation.activeTopic,
        conversationSummary: detail?.conversation.summary,
        visitorMemory,
      });

      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

chatRouter.post(
  '/regenerate',
  validateBody(regenerateSchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof regenerateSchema>;
      const response = await regenerateRagReply(body);
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
);

chatRouter.post(
  '/stream',
  validateBody(chatRequestSchema),
  async (req, res) => {
    const { message, conversationId, sessionId, mode, language } = req.body as z.infer<
      typeof chatRequestSchema
    >;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    const writeEvent = (event: ChatStreamEvent) => {
      if (res.writableEnded) return;
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    };

    try {
      await executeRagChatStream(
        {
          message,
          conversationId,
          sessionId,
          mode,
          language,
          signal: abortController.signal,
        },
        writeEvent
      );
    } catch (err) {
      const statusCode = err instanceof AppError ? err.statusCode : 500;
      const code = err instanceof AppError ? err.code : 'STREAM_ERROR';
      const details = err instanceof AppError ? err.details : undefined;
      const errMessage =
        err instanceof Error ? err.message : 'Streaming request failed.';

      writeEvent({
        type: 'error',
        code,
        statusCode,
        message: errMessage,
        details,
      });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  }
);

chatRouter.post('/', validateBody(chatRequestSchema), async (req, res, next) => {
  try {
    const { message, conversationId, sessionId, mode, language } = req.body as z.infer<
      typeof chatRequestSchema
    >;
    const response = await executeRagChat({
      message,
      conversationId,
      sessionId,
      mode,
      language,
    });
    res.status(200).json(response);
  } catch (err) {
    next(err);
  }
});
