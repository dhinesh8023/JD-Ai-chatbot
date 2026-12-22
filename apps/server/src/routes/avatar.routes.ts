import { Router } from 'express';
import type { AvatarAssetConfig } from '@jd-ai/shared';

export const avatarRouter = Router();

avatarRouter.get('/config', (_req, res) => {
  const config: AvatarAssetConfig = {
    activeMode: '3d',
    model3dUrl: null,
    realPhotoUrl: null,
    voiceEnabled: false,
    lipSyncSupported: false,
    phase: 'Phase 1 (3D .glb & Real Photo assets integrate in Phase 5)',
  };

  res.status(200).json(config);
});
