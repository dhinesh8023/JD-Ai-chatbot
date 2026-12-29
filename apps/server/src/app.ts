import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { corsMiddleware } from './middleware/cors.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { adminRouter } from './routes/admin.routes.js';
import { avatarRouter } from './routes/avatar.routes.js';
import { chatRouter } from './routes/chat.routes.js';
import { dashboardRouter } from './routes/dashboard.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { knowledgeRouter } from './routes/knowledge.routes.js';
import { voiceRouter } from './routes/voice.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(corsMiddleware);
  app.use(express.json({ limit: '1mb' }));

  app.use(
    '/api',
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please slow down and try again shortly.',
        },
      },
    })
  );

  app.get('/', (_req, res) => {
    res.status(200).json({
      name: 'JD-AI Backend API',
      phase: 'Phase 1',
      health: '/api/health',
    });
  });

  app.use('/api/health', healthRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/avatar', avatarRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/knowledge', knowledgeRouter);
  app.use('/api/voice', voiceRouter);
  app.use('/api/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
