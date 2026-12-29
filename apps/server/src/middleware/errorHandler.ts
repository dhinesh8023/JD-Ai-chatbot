import type { NextFunction, Request, Response } from 'express';
import { redactSensitiveText } from '@jd-ai/ai-core';
import { env } from '../config/env.js';
import { recordServerError } from '../services/monitoring.service.js';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    message: string,
    statusCode = 500,
    code = 'INTERNAL_ERROR',
    details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'ROUTE_NOT_FOUND'));
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const isAppError = err instanceof AppError;
  const statusCode = isAppError ? err.statusCode : 500;
  const code = isAppError ? err.code : 'INTERNAL_SERVER_ERROR';
  const rawMessage =
    err instanceof Error ? err.message : 'An unexpected server error occurred.';
  const sanitizedMessage = redactSensitiveText(rawMessage);
  const publicMessage =
    statusCode >= 500 && env.NODE_ENV === 'production'
      ? 'An unexpected internal error occurred. Please try again later.'
      : sanitizedMessage;

  recordServerError({
    statusCode,
    code,
    route: req.originalUrl || req.path || 'unknown',
    method: req.method,
    message: sanitizedMessage,
  });

  if (statusCode >= 500) {
    console.error('[JD-AI Server Error]', {
      code,
      statusCode,
      route: req.originalUrl,
      message: sanitizedMessage,
    });
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message: publicMessage,
      ...(isAppError && err.details !== undefined ? { details: err.details } : {}),
      ...(env.NODE_ENV === 'development' && err instanceof Error && err.stack
        ? { stack: redactSensitiveText(err.stack) }
        : {}),
    },
  });
}
