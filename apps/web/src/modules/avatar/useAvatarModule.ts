import { useCallback, useEffect, useState } from 'react';
import type {
  AvatarAnimationState,
  AvatarAssetConfig,
  AvatarDisplayMode,
  AvatarState,
} from '@jd-ai/shared';
import { apiFetch } from '../../services/apiClient';

export function useAvatarModule() {
  const [state, setState] = useState<AvatarState>({
    displayMode: '3d',
    animationState: 'idle',
    isSpeaking: false,
    isListening: false,
    audioLevel: 0,
    voiceReady: false,
  });

  const [assetConfig, setAssetConfig] = useState<AvatarAssetConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<AvatarAssetConfig>('/api/avatar/config')
      .then((cfg) => {
        if (!active) return;
        setAssetConfig(cfg);
        setState((prev) => ({
          ...prev,
          displayMode: cfg.activeMode,
          voiceReady: cfg.voiceEnabled,
        }));
      })
      .catch((err: unknown) => {
        if (!active) return;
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
