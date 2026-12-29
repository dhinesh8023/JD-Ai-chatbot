import type { NextFunction, Request, Response } from 'express';

const SCRIPT_TAG_REGEX = /<script\b[^>]*>[\s\S]*?<\/script>/gi;
const SCRIPT_OPEN_CLOSE_REGEX = /<\/?script\b[^>]*>/gi;
const INLINE_HANDLER_REGEX = /\son(?:error|load|click|mouseover|focus|blur|submit|change|input|keydown|keyup|mouseenter|mouseleave)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const JAVASCRIPT_URI_REGEX = /(javascript|vbscript|data:text\/html)\s*:/gi;
const CONTROL_CHAR_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Strips NUL/control characters and neutralizes common XSS vectors
 * (`<script>` tags, inline `on*` event handlers, and `javascript:` URIs)
 * while preserving normal technical markdown/code characters.
 */
export function sanitizeString(value: string): string {
  return value
    .replace(CONTROL_CHAR_REGEX, '')
    .replace(SCRIPT_TAG_REGEX, '')
    .replace(SCRIPT_OPEN_CLOSE_REGEX, '')
    .replace(INLINE_HANDLER_REGEX, '')
    .replace(JAVASCRIPT_URI_REGEX, 'blocked-uri:');
}

const SKIP_SANITIZE_KEYS = new Set([
  'password',
  'currentPassword',
  'newPassword',
  'token',
  'accessToken',
  'refreshToken',
]);

/**
 * Recursively sanitizes user-supplied JSON payloads (`req.body`, `req.query`, `req.params`)
 * without mutating credential/token fields that require exact character preservation.
 */
export function sanitizeValue<T>(input: T, keyName?: string, depth = 0): T {
  if (depth > 12 || input === null || input === undefined) {
    return input;
  }
  if (keyName && SKIP_SANITIZE_KEYS.has(keyName)) {
    return input;
  }
  if (typeof input === 'string') {
    return sanitizeString(input) as unknown as T;
  }
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeValue(item, undefined, depth + 1)) as unknown as T;
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
        continue;
      }
      out[k] = sanitizeValue(v, k, depth + 1);
    }
    return out as T;
  }
  return input;
}

/**
 * Express middleware that sanitizes incoming body and query parameters against
 * prototype pollution, NUL-byte injection, and stored/reflected XSS payloads.
 */
export function sanitizeRequestMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    for (const [k, v] of Object.entries(req.query)) {
      if (typeof v === 'string') {
        req.query[k] = sanitizeString(v);
      }
    }
  }
  if (req.params && typeof req.params === 'object') {
    for (const [k, v] of Object.entries(req.params)) {
      if (typeof v === 'string') {
        req.params[k] = sanitizeString(v);
      }
    }
  }
  next();
}
