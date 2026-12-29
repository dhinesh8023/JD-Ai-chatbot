import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

function normalizeOrigin(raw: string): string | null {
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

export function extractWidgetKey(req: Request): string {
  const headerKey = req.headers['x-jd-widget-key'];
  if (typeof headerKey === 'string' && headerKey.trim()) {
    return headerKey.trim();
  }
  if (typeof req.query.widgetKey === 'string' && req.query.widgetKey.trim()) {
    return req.query.widgetKey.trim();
  }
  const body = req.body as { widgetKey?: unknown } | undefined;
  if (typeof body?.widgetKey === 'string' && body.widgetKey.trim()) {
    return body.widgetKey.trim();
  }
  return '';
}

export const widgetRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.WIDGET_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator(req) {
    const key = extractWidgetKey(req) || 'anonymous-widget';
    return `${req.ip || 'unknown'}:${key}`;
  },
  message: {
    success: false,
    error: {
      code: 'WIDGET_RATE_LIMIT_EXCEEDED',
      message: 'Widget request rate limit exceeded. Please wait briefly and try again.',
    },
  },
});

export function requireAuthorizedWidget(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const allowedOrigins = new Set([
    ...env.corsOrigins,
    ...env.widgetAllowedOrigins,
  ]);

  const rawOrigin =
    typeof req.headers.origin === 'string'
      ? req.headers.origin
      : typeof req.headers.referer === 'string'
        ? req.headers.referer
        : '';

  if (rawOrigin) {
    const parsedOrigin = normalizeOrigin(rawOrigin);
    if (!parsedOrigin || !allowedOrigins.has(parsedOrigin)) {
      next(
        new AppError(
          `Website origin "${parsedOrigin ?? rawOrigin}" is not authorized to use this JD-AI widget.`,
          403,
          'WIDGET_ORIGIN_DENIED'
        )
      );
      return;
    }
  }

  const widgetKey = extractWidgetKey(req);
  if (!widgetKey || !env.widgetPublicKeys.includes(widgetKey)) {
    next(
      new AppError(
        'Missing or invalid public JD-AI widget identifier (X-JD-Widget-Key).',
        403,
        'WIDGET_INVALID_PUBLIC_KEY'
      )
    );
    return;
  }

  next();
}
