import cors from 'cors';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

function createOriginChecker(allowedOrigins: string[]) {
  return cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(
        new AppError(
          `Origin "${origin}" is not allowed by CORS policy.`,
          403,
          'CORS_DENIED'
        )
      );
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-JD-Widget-Key'],
  });
}

const standardCors = createOriginChecker(env.corsOrigins);
const widgetCors = createOriginChecker(
  Array.from(new Set([...env.corsOrigins, ...env.widgetAllowedOrigins]))
);

export function corsMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (req.path.startsWith('/api/widget') || req.path === '/jd-ai-widget.js') {
    widgetCors(req, res, next);
    return;
  }
  standardCors(req, res, next);
}
