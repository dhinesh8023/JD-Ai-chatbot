import type { NextFunction, Request, Response } from 'express';
import type { AdminUser } from '@jd-ai/shared';
import { AppError } from './errorHandler.js';
import {
  ADMIN_SESSION_COOKIE,
  validateAdminToken,
} from '../services/admin-auth.service.js';

export interface AdminAuthenticatedRequest extends Request {
  admin?: AdminUser;
  adminSessionId?: string;
}

function extractCookieToken(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === ADMIN_SESSION_COOKIE) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export function extractAdminToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  return extractCookieToken(req.headers.cookie);
}

export async function requireAdmin(
  req: AdminAuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractAdminToken(req);
    if (!token) {
      throw new AppError(
        'Administrator authentication required.',
        401,
        'ADMIN_UNAUTHORIZED'
      );
    }

    const session = await validateAdminToken(token);
    if (!session) {
      throw new AppError(
        'Administrator session is invalid or expired. Please sign in again.',
        401,
        'ADMIN_SESSION_EXPIRED'
      );
    }

    if (session.admin.role !== 'admin') {
      throw new AppError('Administrator role required.', 403, 'ADMIN_FORBIDDEN');
    }

    req.admin = session.admin;
    req.adminSessionId = session.sessionId;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAdmin(
  req: AdminAuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (req.admin?.role === 'admin') {
      next();
      return;
    }
    const token = extractAdminToken(req);
    if (token) {
      const session = await validateAdminToken(token);
      if (session && session.admin.role === 'admin') {
        req.admin = session.admin;
        req.adminSessionId = session.sessionId;
      }
    }
  } catch {
    // Non-fatal: request continues as unauthenticated visitor
  }
  next();
}
