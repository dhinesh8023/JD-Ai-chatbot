import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../config/env.js';
import { AVATAR_PHOTO_DIR } from './avatar.routes.js';
import { knowledgeRouter } from './knowledge.routes.js';
import {
  requireAdmin,
  type AdminAuthenticatedRequest,
} from '../middleware/adminAuth.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import {
  ADMIN_SESSION_COOKIE,
  changeAdminPassword,
  getAuthBackendName,
  listAdminSessions,
  listAuditLogs,
  loginAdmin,
  logoutAdminSession,
  recordAuditEvent,
  revokeAdminSession,
} from '../services/admin-auth.service.js';
import {
  getAdminAnalytics,
  getAdminOverviewStats,
  listAdminConversations,
  runAdminPlayground,
} from '../services/admin-data.service.js';
import { validateGeminiIntegration } from '../services/ai.service.js';
import { getConversationStore } from '../services/conversation-store.js';
import {
  exportSanitizedBackupSnapshot,
  getMonitoringSnapshot,
} from '../services/monitoring.service.js';
import {
  getRuntimeConfig,
  updateRuntimeConfig,
} from '../services/runtime-config.service.js';
import { paginateArray, parsePaginationQuery } from '../utils/pagination.js';

export const adminRouter = Router();

const loginSchema = z.object({
  email: z.string().trim().email('Valid administrator email is required.'),
  password: z.string().min(1, 'Password is required.').max(200),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(200),
});

const configUpdateSchema = z.object({
  ai: z
    .object({
      provider: z.enum(['gemini', 'openai']).optional(),
      model: z.string().trim().max(120).optional(),
      systemPromptOverride: z.string().max(4000).optional(),
      temperature: z.coerce.number().min(0).max(2).optional(),
      maxTokens: z.coerce.number().int().min(64).max(8192).optional(),
      timeoutMs: z.coerce.number().int().min(1000).max(60000).optional(),
      maxRetries: z.coerce.number().int().min(0).max(5).optional(),
    })
    .optional(),
  rag: z
    .object({
      similarityThreshold: z.coerce.number().min(-1).max(1).optional(),
      topK: z.coerce.number().int().min(1).max(20).optional(),
      strictGrounding: z.boolean().optional(),
    })
    .optional(),
  personality: z
    .object({
      defaultMode: z.enum(['auto', 'personal', 'professional']).optional(),
      enabledModes: z
        .array(z.enum(['auto', 'personal', 'professional']))
        .min(1)
        .optional(),
      customPersonaNotes: z.string().max(2000).optional(),
    })
    .optional(),
  language: z
    .object({
      defaultLanguage: z.string().trim().min(1).max(32).optional(),
      autoDetect: z.boolean().optional(),
      preserveFollowUpLanguage: z.boolean().optional(),
      extraLanguages: z.string().max(500).optional(),
    })
    .optional(),
  voice: z
    .object({
      sttProvider: z.enum(['web-speech', 'openai', 'groq']).optional(),
      sttModel: z.string().trim().max(120).optional(),
      ttsProvider: z.enum(['web-speech', 'openai', 'elevenlabs']).optional(),
      ttsModel: z.string().trim().max(120).optional(),
      ttsVoiceId: z.string().trim().max(120).optional(),
      defaultSpeechLocale: z.string().trim().min(2).max(20).optional(),
      autoSpeakDefault: z.boolean().optional(),
    })
    .optional(),
  website: z
    .object({
      brandName: z.string().trim().min(1).max(60).optional(),
      ownerName: z.string().trim().min(1).max(120).optional(),
      welcomeTitle: z.string().trim().min(1).max(240).optional(),
      welcomeSubtitle: z.string().trim().min(1).max(500).optional(),
      publicChatEnabled: z.boolean().optional(),
    })
    .optional(),
  avatar: z
    .object({
      defaultMode: z.enum(['photo', 'photo-2d', 'portrait-3d', '3d']).optional(),
      realPhotoUrl: z.string().trim().max(500).optional(),
      avatarName: z.string().trim().max(120).optional(),
    })
    .optional(),
  security: z
    .object({
      sessionTtlHours: z.coerce.number().int().min(1).max(168).optional(),
      rateLimitMax: z.coerce.number().int().min(10).max(5000).optional(),
      requireStrictOriginCheck: z.boolean().optional(),
    })
    .optional(),
});

const playgroundSchema = z.object({
  question: z.string().trim().min(1, 'Test question is required.').max(2000),
  mode: z.enum(['auto', 'personal', 'professional']).optional().default('auto'),
  language: z.string().trim().min(1).max(32).optional().default('auto'),
  compareModes: z.boolean().optional().default(false),
  includeUnverifiedPreview: z.boolean().optional().default(false),
  customSystemPromptOverride: z.string().max(4000).optional(),
});

function setAdminSessionCookie(res: Response, token: string, expiresAt: string) {
  res.cookie(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    expires: new Date(expiresAt),
    path: '/',
  });
}

// Public auth check / login (NO registration endpoint by design)
adminRouter.post('/auth/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof loginSchema>;
    const result = await loginAdmin({
      email: body.email,
      password: body.password,
      ipAddress: req.ip || 'unknown',
      userAgent: req.headers['user-agent'] || 'unknown',
    });

    setAdminSessionCookie(res, result.sessionToken, result.expiresAt);

    res.status(200).json({
      authenticated: true,
      admin: result.admin,
      sessionToken: result.sessionToken,
      expiresAt: result.expiresAt,
      authBackend: getAuthBackendName(),
      usingDefaultDevPassword: result.usingDefaultDevPassword,
    });
  } catch (err) {
    next(err);
  }
});

// Explicit block on public registration
adminRouter.post('/auth/register', (_req, _res, next) => {
  next(
    new AppError(
      'Public administrator registration is disabled.',
      403,
      'ADMIN_REGISTRATION_DISABLED'
    )
  );
});

// All remaining /api/admin/* endpoints require valid admin session
adminRouter.use(requireAdmin);

adminRouter.get('/auth/me', (req: AdminAuthenticatedRequest, res) => {
  res.status(200).json({
    authenticated: true,
    admin: req.admin,
    sessionId: req.adminSessionId,
    authBackend: getAuthBackendName(),
  });
});

adminRouter.post('/auth/logout', async (req: AdminAuthenticatedRequest, res, next) => {
  try {
    if (req.adminSessionId && req.admin) {
      await logoutAdminSession(req.adminSessionId, req.admin, req.ip || 'unknown');
    }
    res.clearCookie(ADMIN_SESSION_COOKIE, { path: '/' });
    res.status(200).json({ loggedOut: true });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/auth/sessions', async (req: AdminAuthenticatedRequest, res, next) => {
  try {
    const sessions = await listAdminSessions(
      req.admin!.id,
      req.adminSessionId!
    );
    res.status(200).json({ sessions });
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/auth/sessions/:id', async (req: AdminAuthenticatedRequest, res, next) => {
  try {
    const id = String(req.params.id);
    const revoked = await revokeAdminSession(id, req.admin!, req.ip || 'unknown');
    if (!revoked) {
      throw new AppError('Session not found.', 404, 'SESSION_NOT_FOUND');
    }
    if (id === req.adminSessionId) {
      res.clearCookie(ADMIN_SESSION_COOKIE, { path: '/' });
    }
    res.status(200).json({ revoked: true, sessionId: id });
  } catch (err) {
    next(err);
  }
});

adminRouter.post(
  '/auth/change-password',
  validateBody(changePasswordSchema),
  async (req: AdminAuthenticatedRequest, res, next) => {
    try {
      const body = req.body as z.infer<typeof changePasswordSchema>;
      await changeAdminPassword({
        adminId: req.admin!.id,
        currentPassword: body.currentPassword,
        newPassword: body.newPassword,
        ipAddress: req.ip || 'unknown',
      });
      res.status(200).json({ updated: true });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get('/overview', async (_req, res, next) => {
  try {
    const overview = await getAdminOverviewStats();
    res.status(200).json(overview);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/analytics', async (_req, res, next) => {
  try {
    const analytics = await getAdminAnalytics();
    res.status(200).json(analytics);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/config', async (_req, res, next) => {
  try {
    const config = await getRuntimeConfig();
    res.status(200).json(config);
  } catch (err) {
    next(err);
  }
});

adminRouter.patch(
  '/config',
  validateBody(configUpdateSchema),
  async (req: AdminAuthenticatedRequest, res, next) => {
    try {
      const body = req.body as z.infer<typeof configUpdateSchema>;
      const updated = await updateRuntimeConfig(body);
      await recordAuditEvent({
        adminId: req.admin!.id,
        adminEmail: req.admin!.email,
        action: 'config_updated',
        resource: 'system_config',
        ipAddress: req.ip || 'unknown',
        metadata: { sections: Object.keys(body) },
      });
      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get('/conversations', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const { page, limit } = parsePaginationQuery(
      req.query as Record<string, unknown>,
      50,
      150
    );
    const allConversations = await listAdminConversations(q);
    const paginated = paginateArray(allConversations, page, limit);
    res.status(200).json({
      conversations: paginated.items,
      pagination: paginated.pagination,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/monitoring', async (_req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const snapshot = await getMonitoringSnapshot();
    res.status(200).json(snapshot);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/backup/export', async (req: AdminAuthenticatedRequest, res, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const backup = await exportSanitizedBackupSnapshot();
    await recordAuditEvent({
      adminId: req.admin!.id,
      adminEmail: req.admin!.email,
      action: 'backup_exported',
      resource: 'system_backup',
      ipAddress: req.ip || 'unknown',
      metadata: backup.counts,
    });
    res.status(200).json(backup);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/conversations/:id', async (req, res, next) => {
  try {
    const detail = await getConversationStore().getConversation(
      String(req.params.id),
      undefined,
      true
    );
    if (!detail) {
      throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
    }
    res.status(200).json(detail);
  } catch (err) {
    next(err);
  }
});

adminRouter.delete('/conversations/:id', async (req: AdminAuthenticatedRequest, res, next) => {
  try {
    const id = String(req.params.id);
    const deleted = await getConversationStore().deleteConversation(id);
    if (!deleted) {
      throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
    }
    await recordAuditEvent({
      adminId: req.admin!.id,
      adminEmail: req.admin!.email,
      action: 'conversation_deleted',
      resource: 'conversations',
      ipAddress: req.ip || 'unknown',
      metadata: { conversationId: id },
    });
    res.status(200).json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

adminRouter.post(
  '/ai/validate',
  async (req: AdminAuthenticatedRequest, res, next) => {
    try {
      const probeLive = req.body?.probeLive !== false;
      const validation = await validateGeminiIntegration(probeLive);
      await recordAuditEvent({
        adminId: req.admin!.id,
        adminEmail: req.admin!.email,
        action: 'ai_validated',
        resource: 'gemini_integration',
        ipAddress: req.ip || 'unknown',
        metadata: {
          activeModel: validation.activeModel,
          configured: validation.configured,
          liveOk: validation.liveCheck?.ok ?? null,
        },
      });
      res.status(200).json(validation);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/playground',
  validateBody(playgroundSchema),
  async (req: AdminAuthenticatedRequest, res, next) => {
    try {
      const body = req.body as z.infer<typeof playgroundSchema>;
      const result = await runAdminPlayground(body);
      await recordAuditEvent({
        adminId: req.admin!.id,
        adminEmail: req.admin!.email,
        action: 'playground_test',
        resource: 'ai_playground',
        ipAddress: req.ip || 'unknown',
        metadata: {
          mode: body.mode,
          language: body.language,
          compareModes: body.compareModes,
        },
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

// Protected Knowledge & Document CRUD (strictly behind requireAdmin)
adminRouter.use('/knowledge', (req, _res, next) => {
  if (req.method !== 'GET') {
    const authReq = req as AdminAuthenticatedRequest;
    if (authReq.admin) {
      void recordAuditEvent({
        adminId: authReq.admin.id,
        adminEmail: authReq.admin.email,
        action: `knowledge_${req.method.toLowerCase()}`,
        resource: req.path,
        ipAddress: req.ip || 'unknown',
      });
    }
  }
  next();
}, knowledgeRouter);

const avatarPhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },
});

function detectImageExtension(buffer: Buffer): '.jpg' | '.png' | '.webp' | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return '.jpg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return '.png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
}

adminRouter.post(
  '/avatar/photo',
  avatarPhotoUpload.single('file'),
  async (req: AdminAuthenticatedRequest, res, next) => {
    try {
      const file = req.file;
      if (!file) {
        throw new AppError('Image file is required.', 400, 'AVATAR_PHOTO_MISSING');
      }

      const ext = detectImageExtension(file.buffer);
      if (!ext) {
        throw new AppError(
          'Unsupported image file. Upload a valid JPG, PNG, or WEBP photograph.',
          400,
          'INVALID_IMAGE_FORMAT'
        );
      }

      await fs.mkdir(AVATAR_PHOTO_DIR, { recursive: true });
      const filename = `dhinesh-photo-${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;
      const destination = path.resolve(AVATAR_PHOTO_DIR, filename);
      await fs.writeFile(destination, file.buffer);

      const realPhotoUrl = `/api/avatar/photo/${filename}`;
      const updated = await updateRuntimeConfig({
        avatar: { realPhotoUrl },
      });

      await recordAuditEvent({
        adminId: req.admin!.id,
        adminEmail: req.admin!.email,
        action: 'avatar_photo_uploaded',
        resource: 'avatar',
        ipAddress: req.ip || 'unknown',
        metadata: { filename, bytes: file.buffer.length },
      });

      res.status(200).json({ realPhotoUrl, config: updated });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.delete('/avatar/photo', async (req: AdminAuthenticatedRequest, res, next) => {
  try {
    const defaultUrl = '/assets/portrait/dhinesh-portrait.jpg';
    const updated = await updateRuntimeConfig({
      avatar: { realPhotoUrl: defaultUrl },
    });
    await recordAuditEvent({
      adminId: req.admin!.id,
      adminEmail: req.admin!.email,
      action: 'avatar_photo_reset',
      resource: 'avatar',
      ipAddress: req.ip || 'unknown',
    });
    res.status(200).json({ realPhotoUrl: defaultUrl, config: updated });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/security/audit-logs', async (req, res, next) => {
  try {
    const limit =
      typeof req.query.limit === 'string' ? Math.min(100, Number(req.query.limit) || 50) : 50;
    const logs = await listAuditLogs(limit);
    res.status(200).json({ logs });
  } catch (err) {
    next(err);
  }
});
