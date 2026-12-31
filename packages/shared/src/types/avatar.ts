export type AvatarDisplayMode = 'photo' | 'photo-2d' | 'portrait-3d' | '3d';

export type TalkingPhotoProvider = 'browser-2d' | 'd-id' | 'heygen';

export type AvatarAnimationState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface PortraitEyeLandmark {
  x: number;
  yFromTop: number;
  rx: number;
  ry: number;
}

export interface PortraitMouthLandmark {
  x: number;
  yFromTop: number;
  rx: number;
  ry: number;
}

export interface PortraitLandmarks {
  leftEye: PortraitEyeLandmark;
  rightEye: PortraitEyeLandmark;
  mouth: PortraitMouthLandmark;
  faceCenter: { x: number; yFromTop: number };
  cropCenter: { x: number; yFromTop: number };
  cropZoom: number;
}

export const DEFAULT_DHINESH_PORTRAIT_LANDMARKS: PortraitLandmarks = {
  leftEye: { x: 0.538, yFromTop: 0.311, rx: 0.025, ry: 0.011 },
  rightEye: { x: 0.616, yFromTop: 0.308, rx: 0.025, ry: 0.011 },
  mouth: { x: 0.573, yFromTop: 0.354, rx: 0.036, ry: 0.013 },
  faceCenter: { x: 0.572, yFromTop: 0.314 },
  cropCenter: { x: 0.562, yFromTop: 0.365 },
  cropZoom: 1.78,
};

export interface AvatarAssetConfig {
  activeMode: AvatarDisplayMode;
  model3dUrl: string | null;
  realPhotoUrl: string | null;
  avatarName?: string;
  talkingPhotoProvider?: TalkingPhotoProvider;
  staticFallbackEnabled?: boolean;
  landmarks?: PortraitLandmarks;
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
