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
  activeMode: 'portrait-3d',
  model3dUrl: null,
  realPhotoUrl: '/assets/portrait/dhinesh-portrait.jpg',
  avatarName: 'Dhinesh Jayavel — 3D Talking Personal Photo',
  landmarks: DEFAULT_DHINESH_PORTRAIT_LANDMARKS,
  voiceEnabled: true,
  lipSyncSupported: true,
  phase: '3D Talking Personal Photo (Depth Portrait, Eye/Head Motion, TTS Lip-Sync)',
};

export function useAvatarModule() {
  const [state, setState] = useState<AvatarState>({
    displayMode: 'portrait-3d',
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
          realPhotoUrl: cfg.realPhotoUrl || DEFAULT_PORTRAIT_CONFIG.realPhotoUrl,
          landmarks: cfg.landmarks ?? DEFAULT_PORTRAIT_CONFIG.landmarks,
        });
        setConfigError(null);
        setState((prev) => ({
          ...prev,
          displayMode: 'portrait-3d',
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
