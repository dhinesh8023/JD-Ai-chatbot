import { useCallback, useEffect, useState } from 'react';
import type {
  AvatarAnimationState,
  AvatarAssetConfig,
  AvatarDisplayMode,
  AvatarState,
} from '@jd-ai/shared';
import { ApiClientError, apiFetch } from '../../services/apiClient';

const DEFAULT_AVATAR_CONFIG: AvatarAssetConfig = {
  activeMode: '3d',
  model3dUrl: '/assets/avatars/Business_Male_06.low.glb',
  model3dMobileUrl: '/assets/avatars/Business_Male_06.low.glb',
  animationsUrl: '/assets/avatars/rocketbox-anims-male.glb',
  realPhotoUrl: null,
  avatarName: 'Dhinesh Jayavel — 3D Digital Human',
  licenseNotice:
    'Microsoft Rocketbox rigged avatar & animations (MIT License, Copyright 2020 Microsoft)',
  voiceEnabled: true,
  lipSyncSupported: true,
  phase: 'Phase 6B (Three.js + R3F Digital Human Avatar & Lip-Sync)',
};

export function useAvatarModule() {
  const [state, setState] = useState<AvatarState>({
    displayMode: '3d',
    animationState: 'idle',
    isSpeaking: false,
    isListening: false,
    audioLevel: 0,
    voiceReady: true,
  });

  const [assetConfig, setAssetConfig] = useState<AvatarAssetConfig>(DEFAULT_AVATAR_CONFIG);
  const [configError, setConfigError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<AvatarAssetConfig>('/api/avatar/config')
      .then((cfg) => {
        if (!active) return;
        setAssetConfig({
          ...DEFAULT_AVATAR_CONFIG,
          ...cfg,
          model3dUrl: cfg.model3dUrl || DEFAULT_AVATAR_CONFIG.model3dUrl,
          model3dMobileUrl:
            cfg.model3dMobileUrl || cfg.model3dUrl || DEFAULT_AVATAR_CONFIG.model3dMobileUrl,
          animationsUrl: cfg.animationsUrl ?? DEFAULT_AVATAR_CONFIG.animationsUrl,
        });
        setConfigError(null);
        setState((prev) => ({
          ...prev,
          displayMode: cfg.activeMode,
          voiceReady: cfg.voiceEnabled,
        }));
      })
      .catch((err: unknown) => {
        if (!active) return;
        // When deployed without VITE_API_URL connected yet, continue cleanly with built-in 3D assets
        if (err instanceof ApiClientError && err.code === 'API_UNAVAILABLE') {
          setConfigError(null);
          return;
        }
        setConfigError(err instanceof Error ? err.message : 'Unable to load avatar config.');
      });

    return () => {
      active = false;
    };
  }, []);

  const setDisplayMode = useCallback((displayMode: AvatarDisplayMode) => {
    setState((prev) => ({ ...prev, displayMode }));
  }, []);

  const setAnimationState = useCallback((animationState: AvatarAnimationState) => {
    setState((prev) => ({
      ...prev,
      animationState,
      isSpeaking: animationState === 'speaking',
      isListening: animationState === 'listening',
    }));
  }, []);

  return {
    avatarState: state,
    assetConfig,
    configError,
    setDisplayMode,
    setAnimationState,
  };
}
