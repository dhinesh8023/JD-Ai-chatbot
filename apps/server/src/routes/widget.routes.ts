import { Router } from 'express';
import { z } from 'zod';
import {
  PERSONALITY_MODES,
  SPEECH_LOCALES,
  type ChatStreamEvent,
} from '@jd-ai/shared';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import {
  extractWidgetKey,
  requireAuthorizedWidget,
  widgetRateLimiter,
} from '../middleware/widgetSecurity.js';
import { getAIStatus } from '../services/ai.service.js';
import {
  executeRagChat,
  executeRagChatStream,
} from '../services/rag.service.js';
import { getRuntimeConfig } from '../services/runtime-config.service.js';

export const widgetRouter = Router();

const allowedLanguageIds = new Set(env.supportedLanguages.map((l) => l.id));
const languageSchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .refine((val) => allowedLanguageIds.has(val), {
    message: 'Unsupported language code.',
  });

const widgetChatSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty.').max(2000),
  conversationId: z.string().uuid().optional(),
  sessionId: z.string().trim().min(1).max(128).optional(),
  mode: z.enum(['auto', 'personal', 'professional']).default('auto'),
  language: languageSchema.default('auto'),
  widgetKey: z.string().trim().max(120).optional(),
});

widgetRouter.use(widgetRateLimiter);
widgetRouter.use(requireAuthorizedWidget);

widgetRouter.get('/config', async (req, res, next) => {
  try {
    const runtime = await getRuntimeConfig();
    const ai = getAIStatus();
    res.status(200).json({
      widgetKey: extractWidgetKey(req),
      originVerified: true,
      publicChatEnabled: runtime.website.publicChatEnabled,
      branding: {
        brandName: runtime.website.brandName,
        ownerName: runtime.website.ownerName,
        welcomeTitle: runtime.website.welcomeTitle,
        welcomeSubtitle: runtime.website.welcomeSubtitle,
      },
      defaults: {
        mode: runtime.personality.defaultMode,
        language: runtime.language.defaultLanguage,
        speechLocale: runtime.voice.defaultSpeechLocale,
      },
      personalityModes: PERSONALITY_MODES,
      supportedLanguages: env.supportedLanguages,
      speechLocales: SPEECH_LOCALES,
      aiReady: ai.configured,
      aiProvider: ai.activeProvider,
    });
  } catch (err) {
    next(err);
  }
});

widgetRouter.post(
  '/chat',
  validateBody(widgetChatSchema),
  async (req, res, next) => {
    try {
      const runtime = await getRuntimeConfig();
      if (!runtime.website.publicChatEnabled) {
        throw new AppError(
          'Public chatbot interaction is currently paused by the administrator.',
          503,
          'PUBLIC_CHAT_DISABLED'
        );
      }

      const body = req.body as z.infer<typeof widgetChatSchema>;
      const response = await executeRagChat({
        message: body.message,
        conversationId: body.conversationId,
        sessionId: body.sessionId,
        mode: body.mode,
        language: body.language,
      });
      res.status(200).json(response);
    } catch (err) {
      next(err);
    }
  }
);

widgetRouter.post(
  '/chat/stream',
  validateBody(widgetChatSchema),
  async (req, res) => {
    const runtime = await getRuntimeConfig();
    if (!runtime.website.publicChatEnabled) {
      res.status(503).json({
        success: false,
        error: {
          code: 'PUBLIC_CHAT_DISABLED',
          message: 'Public chatbot interaction is currently paused by the administrator.',
        },
      });
      return;
    }

    const body = req.body as z.infer<typeof widgetChatSchema>;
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
          message: body.message,
          conversationId: body.conversationId,
          sessionId: body.sessionId,
          mode: body.mode,
          language: body.language,
          signal: abortController.signal,
        },
        writeEvent
      );
    } catch (err) {
      const statusCode = err instanceof AppError ? err.statusCode : 500;
      const code = err instanceof AppError ? err.code : 'STREAM_ERROR';
      const details = err instanceof AppError ? err.details : undefined;
      writeEvent({
        type: 'error',
        code,
        statusCode,
        message: err instanceof Error ? err.message : 'Widget stream failed.',
        details,
      });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  }
);
