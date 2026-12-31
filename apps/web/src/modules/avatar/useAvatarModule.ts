import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_DHINESH_PORTRAIT_LANDMARKS,
  type AvatarAnimationState,
  type AvatarAssetConfig,
  type AvatarDisplayMode,
  type AvatarState,
} from '@jd-ai/shared';
import { ApiClientError, apiFetch } from '../../services/apiClient';

const DEFAULT_PORTRAIT_CONFIG: AvatarAssetConfig = {
  activeMode: 'photo',
  model3dUrl: null,
  realPhotoUrl: '/assets/portrait/dhinesh-portrait.jpg',
  avatarName: 'Dhinesh Jayavel — Talking Personal Photo',
  talkingPhotoProvider: 'browser-2d',
  staticFallbackEnabled: true,
  landmarks: DEFAULT_DHINESH_PORTRAIT_LANDMARKS,
  voiceEnabled: true,
  lipSyncSupported: true,
  phase: 'Phase 10 — Normal Talking Personal Photo (2D Lip-Sync, Blinking, Expressions & Static Fallback)',
};

export function useAvatarModule() {
  const [state, setState] = useState<AvatarState>({
    displayMode: 'photo',
    animationState: 'idle',
    isSpeaking: false,
    isListening: false,
    audioLevel: 0,
    voiceReady: true,
  });

  const [assetConfig, setAssetConfig] = useState<AvatarAssetConfig>(DEFAULT_PORTRAIT_CONFIG);
  const [configError, setConfigError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<AvatarAssetConfig>('/api/avatar/config')
      .then((cfg) => {
        if (!active) return;
        setAssetConfig({
          ...DEFAULT_PORTRAIT_CONFIG,
          ...cfg,
          activeMode: 'photo',
          realPhotoUrl: cfg.realPhotoUrl || DEFAULT_PORTRAIT_CONFIG.realPhotoUrl,
          landmarks: cfg.landmarks ?? DEFAULT_PORTRAIT_CONFIG.landmarks,
        });
        setConfigError(null);
        setState((prev) => ({
          ...prev,
          displayMode: 'photo',
          voiceReady: cfg.voiceEnabled,
        }));
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiClientError && err.code === 'API_UNAVAILABLE') {
          setConfigError(null);
          return;
        }
        setConfigError(
          err instanceof Error ? err.message : 'Unable to load talking portrait config.'
        );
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
