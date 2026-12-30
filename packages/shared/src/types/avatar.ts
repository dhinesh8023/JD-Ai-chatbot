export type AvatarDisplayMode = '3d' | 'photo';

export type AvatarAnimationState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface AvatarAssetConfig {
  activeMode: AvatarDisplayMode;
  model3dUrl: string | null;
  model3dMobileUrl?: string | null;
  animationsUrl?: string | null;
  realPhotoUrl: string | null;
  avatarName?: string;
  licenseNotice?: string;
  voiceEnabled: boolean;
  lipSyncSupported: boolean;
  phase: string;
}

export interface AvatarState {
  displayMode: AvatarDisplayMode;
  animationState: AvatarAnimationState;
  isSpeaking: boolean;
  isListening: boolean;
  audioLevel: number;
  voiceReady: boolean;
}
