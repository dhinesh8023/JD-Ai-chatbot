export type VoiceSttProvider = 'web-speech' | 'openai' | 'groq';
export type VoiceTtsProvider = 'web-speech' | 'openai' | 'elevenlabs';

export type RecordingStatus =
  | 'idle'
  | 'requesting_permission'
  | 'recording'
  | 'transcribing'
  | 'preview'
  | 'error';

export type PlaybackStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'error';

export interface SpeechLocaleOption {
  code: string;
  label: string;
  languageId: string;
}

export const SPEECH_LOCALES: SpeechLocaleOption[] = [
  { code: 'en-IN', label: 'English / Thanglish (India)', languageId: 'en' },
  { code: 'en-US', label: 'English (US)', languageId: 'en' },
  { code: 'ta-IN', label: 'Tamil (தமிழ்)', languageId: 'ta' },
  { code: 'hi-IN', label: 'Hindi (हिन्दी)', languageId: 'hi' },
];

export interface VoiceSettings {
  speechLocale: string;
  autoSpeakResponses: boolean;
  muted?: boolean;
  voiceConsentGranted?: boolean;
  ttsSpeed: number;
  selectedVoiceURI: string;
}

export interface VoiceConfigResponse {
  phase: string;
  audioRetention?: 'none';
  stt: {
    provider: VoiceSttProvider;
    cloudConfigured: boolean;
    model: string;
    supportedLocales: SpeechLocaleOption[];
  };
  tts: {
    provider: VoiceTtsProvider;
    cloudConfigured: boolean;
    model: string;
  };
  limitations: string[];
}
