import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { AppError } from './errorHandler.js';

export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(
        new AppError(
          'Request body validation failed.',
          400,
          'VALIDATION_ERROR',
          result.error.flatten().fieldErrors
        )
      );
      return;
    }
    req.body = result.data;
    next();
  };
}
