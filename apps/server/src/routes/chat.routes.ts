import { Router } from 'express';
import { z } from 'zod';
import type { ChatStatusResponse } from '@jd-ai/shared';
import { validateBody } from '../middleware/validate.js';
import { generateChatResponse, getAIStatus } from '../services/ai.service.js';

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
  const payload: ChatStatusResponse = {
    ready: false, // Live RAG inference activates in Phase 3
    phase: 'Phase 1',
    activeProvider: aiStatus.activeProvider,
    ragEnabled: false,
    message: aiStatus.details,
  };
  res.status(200).json(payload);
});

chatRouter.post('/', validateBody(chatRequestSchema), async (req, res, next) => {
  try {
    const { message, mode, language } = req.body as z.infer<typeof chatRequestSchema>;
    const result = await generateChatResponse({ message, mode, language });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
