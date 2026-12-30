import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import type { AvatarAssetConfig } from '@jd-ai/shared';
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
    const avatarCfg = runtime.avatar;

    const model3dUrl =
      avatarCfg?.model3dUrl?.trim() ||
      env.AVATAR_3D_MODEL_URL ||
      '/assets/avatars/Business_Male_06.low.glb';
    const model3dMobileUrl =
      avatarCfg?.model3dMobileUrl?.trim() ||
      env.AVATAR_3D_MOBILE_URL ||
      model3dUrl;
    const animationsUrl =
      avatarCfg?.animationsUrl?.trim() ||
      env.AVATAR_ANIMATIONS_URL ||
      '/assets/avatars/rocketbox-anims-male.glb';
    const realPhotoUrl =
      avatarCfg?.realPhotoUrl?.trim() || env.AVATAR_REAL_PHOTO_URL || null;

    const config: AvatarAssetConfig = {
      activeMode: avatarCfg?.defaultMode ?? env.AVATAR_DEFAULT_MODE,
      model3dUrl,
      model3dMobileUrl,
      animationsUrl,
      realPhotoUrl,
      avatarName: avatarCfg?.avatarName || 'Dhinesh Jayavel — 3D Digital Human',
      licenseNotice:
        avatarCfg?.licenseNotice ||
        'Microsoft Rocketbox rigged avatar & animations (MIT License, Copyright 2020 Microsoft)',
      voiceEnabled: true,
      lipSyncSupported: true,
      phase: 'Phase 6B (Three.js + R3F Digital Human Avatar & Lip-Sync)',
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
        error: { code: 'INVALID_AVATAR_PHOTO', message: 'Invalid avatar image path.' },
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
        error: { code: 'AVATAR_PHOTO_NOT_FOUND', message: 'Avatar photograph not found.' },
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
