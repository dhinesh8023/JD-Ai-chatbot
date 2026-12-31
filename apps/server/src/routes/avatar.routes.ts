import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import {
  DEFAULT_DHINESH_PORTRAIT_LANDMARKS,
  type AvatarAssetConfig,
} from '@jd-ai/shared';
import { env } from '../config/env.js';
import { getRuntimeConfig } from '../services/runtime-config.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const AVATAR_PHOTO_DIR = path.resolve(
  __dirname,
  '../../.local-data/avatar-photos'
);

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export const avatarRouter = Router();

avatarRouter.get('/config', async (_req, res, next) => {
  try {
    const runtime = await getRuntimeConfig();
    const portraitCfg = runtime.avatar;

    const realPhotoUrl =
      portraitCfg?.realPhotoUrl?.trim() ||
      env.AVATAR_REAL_PHOTO_URL ||
      '/assets/portrait/dhinesh-portrait.jpg';

    const config: AvatarAssetConfig = {
      activeMode: 'photo',
      model3dUrl: null,
      realPhotoUrl,
      avatarName:
        portraitCfg?.avatarName || 'Dhinesh Jayavel — Talking Personal Photo',
      talkingPhotoProvider: env.TALKING_PHOTO_PROVIDER,
      staticFallbackEnabled: true,
      landmarks: DEFAULT_DHINESH_PORTRAIT_LANDMARKS,
      voiceEnabled: true,
      lipSyncSupported: true,
      phase: 'Phase 10 — Normal Talking Personal Photo (2D Lip-Sync, Blinking, Expressions & Static Fallback)',
    };

    res.setHeader('Cache-Control', 'no-cache');
    res.status(200).json(config);
  } catch (err) {
    next(err);
  }
});

avatarRouter.get('/photo/:filename', async (req, res, next) => {
  try {
    const rawName = String(req.params.filename || '');
    const safeName = path.basename(rawName);
    const ext = path.extname(safeName).toLowerCase();

    if (
      !safeName ||
      safeName !== rawName ||
      !/^[a-zA-Z0-9._-]+$/.test(safeName) ||
      !MIME_BY_EXT[ext]
    ) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_AVATAR_PHOTO', message: 'Invalid portrait image path.' },
      });
      return;
    }

    const fullPath = path.resolve(AVATAR_PHOTO_DIR, safeName);
    if (!fullPath.startsWith(AVATAR_PHOTO_DIR)) {
      res.status(403).end();
      return;
    }

    const bytes = await fs.readFile(fullPath).catch(() => null);
    if (!bytes) {
      res.status(404).json({
        success: false,
        error: { code: 'AVATAR_PHOTO_NOT_FOUND', message: 'Portrait photograph not found.' },
      });
      return;
    }

    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.type(MIME_BY_EXT[ext]).send(bytes);
  } catch (err) {
    next(err);
  }
});
