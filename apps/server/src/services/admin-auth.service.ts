import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  AdminAuditEntry,
  AdminSessionInfo,
  AdminUser,
} from '@jd-ai/shared';
import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';
import { AppError } from '../middleware/errorHandler.js';
import { getRuntimeConfigSync } from './runtime-config.service.js';

export const ADMIN_SESSION_COOKIE = 'jd_admin_session';

const DEV_BOOTSTRAP_PASSWORD = 'jd-admin-local-change-me';
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 10;

interface StoredAdminUser extends AdminUser {
  passwordHash: string;
  isActive: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
}

interface StoredAdminSession {
  id: string;
  adminId: string;
  tokenHash: string;
  ipAddress: string;
  userAgent: string;
  expiresAt: string;
  lastActiveAt: string;
  revokedAt: string | null;
  createdAt: string;
}

interface LocalAdminDb {
  users: StoredAdminUser[];
  sessions: StoredAdminSession[];
  auditLogs: AdminAuditEntry[];
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_ADMIN_DB_PATH = path.resolve(__dirname, '../../.local-data/admin-db.json');

const ephemeralSecret = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return env.ADMIN_SESSION_SECRET.trim() || ephemeralSecret;
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasswordHash(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const salt = parts[1];
  const expectedHex = parts[2];
  if (!salt || !expectedHex) return false;

  const actual = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function hashToken(rawToken: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(rawToken)
    .digest('hex');
}

function toPublicAdmin(user: StoredAdminUser): AdminUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: 'admin',
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

let writeQueue: Promise<unknown> = Promise.resolve();
let warnedDefaultPassword = false;

function resolveBootstrapPassword(): {
  passwordHash: string;
  usingDefaultDevPassword: boolean;
} {
  if (env.ADMIN_PASSWORD_HASH.trim()) {
    return {
      passwordHash: env.ADMIN_PASSWORD_HASH.trim(),
      usingDefaultDevPassword: false,
    };
  }
  if (env.ADMIN_PASSWORD.trim()) {
    return {
      passwordHash: hashPassword(env.ADMIN_PASSWORD.trim()),
      usingDefaultDevPassword: false,
    };
  }
  if (env.NODE_ENV === 'production') {
    throw new AppError(
      'Admin login is disabled in production until ADMIN_PASSWORD or ADMIN_PASSWORD_HASH is configured.',
      503,
      'ADMIN_CREDENTIALS_UNCONFIGURED'
    );
  }
  if (!warnedDefaultPassword) {
    warnedDefaultPassword = true;
    console.warn(
      `[JD-AI Security] ADMIN_PASSWORD not set in .env; seeded development admin (${env.ADMIN_EMAIL}) with bootstrap password. Change it in Security Settings or set ADMIN_PASSWORD in .env.`
    );
  }
  return {
    passwordHash: hashPassword(DEV_BOOTSTRAP_PASSWORD),
    usingDefaultDevPassword: true,
  };
}

async function readLocalDbFromDisk(): Promise<LocalAdminDb> {
  await fs.mkdir(path.dirname(LOCAL_ADMIN_DB_PATH), { recursive: true });
  try {
    const raw = await fs.readFile(LOCAL_ADMIN_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalAdminDb>;
    return {
      users: parsed.users ?? [],
      sessions: parsed.sessions ?? [],
      auditLogs: parsed.auditLogs ?? [],
    };
  } catch {
    return { users: [], sessions: [], auditLogs: [] };
  }
}

async function readLocalDb(): Promise<LocalAdminDb> {
  await writeQueue.catch(() => undefined);
  return readLocalDbFromDisk();
}

async function mutateLocalDb<T>(
  fn: (db: LocalAdminDb) => T | Promise<T>
): Promise<T> {
  const run = writeQueue.then(async () => {
    const db = await readLocalDbFromDisk();
    const result = await fn(db);
    const tmpPath = `${LOCAL_ADMIN_DB_PATH}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(db, null, 2), 'utf8');
    await fs.rename(tmpPath, LOCAL_ADMIN_DB_PATH);
    return result;
  });
  writeQueue = run.catch(() => undefined);
  return run;
}

async function ensureAdminUserLocal(): Promise<{
  user: StoredAdminUser;
  usingDefaultDevPassword: boolean;
}> {
  let usingDefault = false;
  const user = await mutateLocalDb((db) => {
    const normalizedEmail = env.ADMIN_EMAIL.toLowerCase();
    let existing = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (!existing) {
      const boot = resolveBootstrapPassword();
      usingDefault = boot.usingDefaultDevPassword;
      const now = new Date().toISOString();
      existing = {
        id: crypto.randomUUID(),
        email: normalizedEmail,
        displayName: 'Dhinesh Jayavel (Admin)',
        passwordHash: boot.passwordHash,
        role: 'admin',
        isActive: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
        createdAt: now,
      };
      db.users.push(existing);
    } else if (env.ADMIN_PASSWORD.trim()) {
      // Allow explicit .env ADMIN_PASSWORD override if configured
      if (!verifyPasswordHash(env.ADMIN_PASSWORD.trim(), existing.passwordHash)) {
        existing.passwordHash = hashPassword(env.ADMIN_PASSWORD.trim());
        existing.failedLoginAttempts = 0;
        existing.lockedUntil = null;
      }
    }
    return existing;
  });

  return { user, usingDefaultDevPassword: usingDefault };
}

export function getAuthBackendName(): 'supabase' | 'local-fallback' {
  return supabaseAdmin ? 'supabase' : 'local-fallback';
}

export async function recordAuditEvent(params: {
  adminId?: string | null;
  adminEmail: string;
  action: string;
  resource: string;
  ipAddress?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const entry: AdminAuditEntry = {
    id: crypto.randomUUID(),
    adminEmail: params.adminEmail,
    action: params.action,
    resource: params.resource,
    ipAddress: params.ipAddress ?? 'unknown',
    metadata: params.metadata ?? {},
    createdAt: new Date().toISOString(),
  };

  if (supabaseAdmin) {
    try {
      await supabaseAdmin.from('admin_audit_logs').insert({
        id: entry.id,
        admin_id: params.adminId ?? null,
        admin_email: entry.adminEmail,
        action: entry.action,
        resource: entry.resource,
        ip_address: entry.ipAddress,
        metadata: entry.metadata,
      });
    } catch {
      // fallback to local log
    }
  }

  await mutateLocalDb((db) => {
    db.auditLogs.unshift(entry);
    db.auditLogs = db.auditLogs.slice(0, 200);
  });
}

export async function listAuditLogs(limit = 50): Promise<AdminAuditEntry[]> {
  if (supabaseAdmin) {
    try {
      const { data } = await supabaseAdmin
        .from('admin_audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (data && data.length > 0) {
        return data.map((row) => ({
          id: row.id as string,
          adminEmail: row.admin_email as string,
          action: row.action as string,
          resource: row.resource as string,
          ipAddress: (row.ip_address as string) ?? 'unknown',
          metadata: (row.metadata as Record<string, unknown>) ?? {},
          createdAt: row.created_at as string,
        }));
      }
    } catch {
      // fallback
    }
  }

  const db = await readLocalDb();
  return db.auditLogs.slice(0, limit);
}

export async function loginAdmin(params: {
  email: string;
  password: string;
  ipAddress: string;
  userAgent: string;
}): Promise<{
  admin: AdminUser;
  sessionToken: string;
  expiresAt: string;
  usingDefaultDevPassword: boolean;
}> {
  const emailLower = params.email.trim().toLowerCase();

  // Bootstrap/sync admin user in Supabase if configured, or local fallback
  const { user: localUser, usingDefaultDevPassword } = await ensureAdminUserLocal();

  if (localUser.email.toLowerCase() !== emailLower) {
    await recordAuditEvent({
      adminEmail: emailLower,
      action: 'login_failed',
      resource: 'admin_auth',
      ipAddress: params.ipAddress,
      metadata: { reason: 'unknown_email' },
    });
    throw new AppError('Invalid administrator email or password.', 401, 'ADMIN_INVALID_CREDENTIALS');
  }

  if (localUser.lockedUntil && new Date(localUser.lockedUntil).getTime() > Date.now()) {
    throw new AppError(
      'Too many failed login attempts. Administrator account is temporarily locked.',
      429,
      'ADMIN_ACCOUNT_LOCKED'
    );
  }

  const passwordOk = verifyPasswordHash(params.password, localUser.passwordHash);
  if (!passwordOk) {
    await mutateLocalDb((db) => {
      const target = db.users.find((u) => u.id === localUser.id);
      if (!target) return;
      target.failedLoginAttempts += 1;
      if (target.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
        target.lockedUntil = new Date(
          Date.now() + LOCK_MINUTES * 60_000
        ).toISOString();
      }
    });
    await recordAuditEvent({
      adminId: localUser.id,
      adminEmail: localUser.email,
      action: 'login_failed',
      resource: 'admin_auth',
      ipAddress: params.ipAddress,
      metadata: { reason: 'invalid_password' },
    });
    throw new AppError('Invalid administrator email or password.', 401, 'ADMIN_INVALID_CREDENTIALS');
  }

  const ttlHours = getRuntimeConfigSync().security.sessionTtlHours || env.ADMIN_SESSION_TTL_HOURS;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlHours * 3_600_000).toISOString();
  const sessionId = crypto.randomUUID();
  const rawSecretPart = crypto.randomBytes(24).toString('hex');
  const sessionToken = `${sessionId}.${rawSecretPart}`;
  const tokenHash = hashToken(sessionToken);

  const sessionRecord: StoredAdminSession = {
    id: sessionId,
    adminId: localUser.id,
    tokenHash,
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
    expiresAt,
    lastActiveAt: now.toISOString(),
    revokedAt: null,
    createdAt: now.toISOString(),
  };

  await mutateLocalDb((db) => {
    const target = db.users.find((u) => u.id === localUser.id);
    if (target) {
      target.failedLoginAttempts = 0;
      target.lockedUntil = null;
      target.lastLoginAt = now.toISOString();
    }
    db.sessions.unshift(sessionRecord);
    db.sessions = db.sessions.slice(0, 50);
  });

  if (supabaseAdmin) {
    try {
      await supabaseAdmin.from('admin_users').upsert(
        {
          id: localUser.id,
          email: localUser.email,
          display_name: localUser.displayName,
          password_hash: localUser.passwordHash,
          role: 'admin',
          is_active: true,
          last_login_at: now.toISOString(),
        },
        { onConflict: 'email' }
      );
      await supabaseAdmin.from('admin_sessions').insert({
        id: sessionRecord.id,
        admin_id: localUser.id,
        token_hash: tokenHash,
        ip_address: sessionRecord.ipAddress,
        user_agent: sessionRecord.userAgent,
        expires_at: expiresAt,
      });
    } catch {
      // local session fallback remains active
    }
  }

  await recordAuditEvent({
    adminId: localUser.id,
    adminEmail: localUser.email,
    action: 'login_success',
    resource: 'admin_auth',
    ipAddress: params.ipAddress,
  });

  return {
    admin: toPublicAdmin({ ...localUser, lastLoginAt: now.toISOString() }),
    sessionToken,
    expiresAt,
    usingDefaultDevPassword,
  };
}

export async function validateAdminToken(rawToken: string): Promise<{
  admin: AdminUser;
  sessionId: string;
  expiresAt: string;
} | null> {
  if (!rawToken || !rawToken.includes('.')) return null;
  const tokenHash = hashToken(rawToken);
  const db = await readLocalDb();
  const session = db.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session || session.revokedAt) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) return null;

  const user = db.users.find((u) => u.id === session.adminId);
  if (!user || !user.isActive || user.role !== 'admin') return null;

  // Update lastActiveAt asynchronously without blocking read
  void mutateLocalDb((d) => {
    const s = d.sessions.find((item) => item.id === session.id);
    if (s) s.lastActiveAt = new Date().toISOString();
  });

  return {
    admin: toPublicAdmin(user),
    sessionId: session.id,
    expiresAt: session.expiresAt,
  };
}

export async function logoutAdminSession(
  sessionId: string,
  admin: AdminUser,
  ipAddress: string
): Promise<void> {
  const now = new Date().toISOString();
  await mutateLocalDb((db) => {
    const s = db.sessions.find((item) => item.id === sessionId);
    if (s) s.revokedAt = now;
  });

  if (supabaseAdmin) {
    try {
      await supabaseAdmin
        .from('admin_sessions')
        .update({ revoked_at: now })
        .eq('id', sessionId);
    } catch {
      // ignore
    }
  }

  await recordAuditEvent({
    adminId: admin.id,
    adminEmail: admin.email,
    action: 'logout',
    resource: 'admin_auth',
    ipAddress,
    metadata: { sessionId },
  });
}

export async function listAdminSessions(
  adminId: string,
  currentSessionId: string
): Promise<AdminSessionInfo[]> {
  const db = await readLocalDb();
  const nowMs = Date.now();
  return db.sessions
    .filter(
      (s) =>
        s.adminId === adminId &&
        !s.revokedAt &&
        new Date(s.expiresAt).getTime() > nowMs
    )
    .map((s) => ({
      id: s.id,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
      lastActiveAt: s.lastActiveAt,
      current: s.id === currentSessionId,
    }));
}

export async function revokeAdminSession(
  sessionId: string,
  admin: AdminUser,
  ipAddress: string
): Promise<boolean> {
  const now = new Date().toISOString();
  const found = await mutateLocalDb((db) => {
    const s = db.sessions.find(
      (item) => item.id === sessionId && item.adminId === admin.id
    );
    if (!s) return false;
    s.revokedAt = now;
    return true;
  });

  if (found) {
    await recordAuditEvent({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'revoke_session',
      resource: 'admin_sessions',
      ipAddress,
      metadata: { revokedSessionId: sessionId },
    });
  }
  return found;
}

export async function changeAdminPassword(params: {
  adminId: string;
  currentPassword: string;
  newPassword: string;
  ipAddress: string;
}): Promise<void> {
  const user = await mutateLocalDb((db) => {
    const target = db.users.find((u) => u.id === params.adminId);
    if (!target) {
      throw new AppError('Administrator account not found.', 404, 'ADMIN_NOT_FOUND');
    }
    if (!verifyPasswordHash(params.currentPassword, target.passwordHash)) {
      throw new AppError('Current password is incorrect.', 401, 'INVALID_CURRENT_PASSWORD');
    }
    target.passwordHash = hashPassword(params.newPassword);
    target.failedLoginAttempts = 0;
    target.lockedUntil = null;
    return target;
  });

  if (supabaseAdmin) {
    try {
      await supabaseAdmin
        .from('admin_users')
        .update({ password_hash: user.passwordHash })
        .eq('id', user.id);
    } catch {
      // ignore
    }
  }

  await recordAuditEvent({
    adminId: user.id,
    adminEmail: user.email,
    action: 'password_changed',
    resource: 'admin_security',
    ipAddress: params.ipAddress,
  });
}
