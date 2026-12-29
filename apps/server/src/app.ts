import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { corsMiddleware } from './middleware/cors.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { sanitizeRequestMiddleware } from './middleware/sanitize.js';
import { requestMonitoringMiddleware } from './services/monitoring.service.js';
import { adminRouter } from './routes/admin.routes.js';
import { avatarRouter } from './routes/avatar.routes.js';
import { chatRouter } from './routes/chat.routes.js';
import { dashboardRouter } from './routes/dashboard.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { knowledgeRouter } from './routes/knowledge.routes.js';
import { voiceRouter } from './routes/voice.routes.js';
import { widgetRouter } from './routes/widget.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      frameguard: { action: 'deny' },
    })
  );
  app.use(corsMiddleware);
  app.use(requestMonitoringMiddleware);
  app.use(express.json({ limit: '1mb' }));
  app.use(sanitizeRequestMiddleware);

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

  // Stricter anti-brute-force limiter for administrator authentication attempts
  app.use(
    '/api/admin/auth/login',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 30,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: {
          code: 'LOGIN_RATE_LIMIT_EXCEEDED',
          message: 'Too many administrator login attempts. Please wait before retrying.',
        },
      },
    })
  );

  // Dedicated chat route burst protection
  app.use(
    '/api/chat',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 120,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: {
          code: 'CHAT_RATE_LIMIT_EXCEEDED',
          message: 'Too many chat requests in a short window. Please pause briefly.',
        },
      },
    })
  );

  app.get('/', (_req, res) => {
    res.status(200).json({
      name: 'JD-AI Backend API',
      phase: 'Phase 9',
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
  app.use('/api/widget', widgetRouter);

  // Serve compiled embeddable widget bundle for cross-origin <script src="..."> embeds
  app.get('/jd-ai-widget.js', (_req, res) => {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const bundlePath = path.resolve(__dirname, '../../widget/dist/jd-ai-widget.js');
    if (!fs.existsSync(bundlePath)) {
      res.status(404).type('text/plain').send('Widget bundle not built yet. Run npm run build:widget.');
      return;
    }
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.type('application/javascript').send(fs.readFileSync(bundlePath, 'utf8'));
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
