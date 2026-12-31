import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SPEECH_LOCALES,
  type AvatarAnimationState,
  type ChatMessage,
  type PlaybackStatus,
  type RecordingStatus,
  type VoiceConfigResponse,
  type VoiceSettings,
} from '@jd-ai/shared';
import { buildApiUrl } from '../../config/env';
import { ApiClientError, apiFetch } from '../../services/apiClient';
import type { LiveLipSyncSignal } from '../avatar/lipSyncEngine';

const VOICE_SETTINGS_STORAGE_KEY = 'jd_ai_voice_settings_v2';

const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  speechLocale: 'en-IN',
  autoSpeakResponses: true,
  muted: false,
  voiceConsentGranted: true,
  ttsSpeed: 1,
  selectedVoiceURI: '',
};

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: ((this: SpeechRecognitionLike, ev: Event) => void) | null;
  onresult: ((this: SpeechRecognitionLike, ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((this: SpeechRecognitionLike, ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: ((this: SpeechRecognitionLike, ev: Event) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function loadSavedVoiceSettings(): VoiceSettings {
  try {
    const raw =
      localStorage.getItem(VOICE_SETTINGS_STORAGE_KEY) ??
      localStorage.getItem('jd_ai_voice_settings');
    if (!raw) return DEFAULT_VOICE_SETTINGS;
    const isLegacyV1 = !localStorage.getItem(VOICE_SETTINGS_STORAGE_KEY);
    const parsed = JSON.parse(raw) as Partial<VoiceSettings>;
    const muted = Boolean(parsed.muted ?? false);
    return {
      speechLocale:
        typeof parsed.speechLocale === 'string' && parsed.speechLocale.trim()
          ? parsed.speechLocale
          : DEFAULT_VOICE_SETTINGS.speechLocale,
      autoSpeakResponses: isLegacyV1
        ? true
        : parsed.autoSpeakResponses !== undefined
          ? Boolean(parsed.autoSpeakResponses) && !muted
          : !muted,
      muted,
      ttsSpeed:
        typeof parsed.ttsSpeed === 'number' && parsed.ttsSpeed >= 0.5 && parsed.ttsSpeed <= 2
          ? parsed.ttsSpeed
          : DEFAULT_VOICE_SETTINGS.ttsSpeed,
      selectedVoiceURI:
        typeof parsed.selectedVoiceURI === 'string' ? parsed.selectedVoiceURI : '',
    };
  } catch {
    return DEFAULT_VOICE_SETTINGS;
  }
}

function cleanSpeechText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[S\d+\]/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/github\.com\/[^\s)]+/gi, 'GitHub repository link')
    .replace(/https?:\/\/([^\s/]+)[^\s)]*/gi, '$1 link')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveTargetLang(languageHint: string | undefined, fallbackLocale: string): string {
  switch (languageHint) {
    case 'ta':
      return 'ta-IN';
    case 'hi':
      return 'hi-IN';
    case 'en':
    case 'thanglish':
      return fallbackLocale.startsWith('en') ? fallbackLocale : 'en-IN';
    default:
      return fallbackLocale;
  }
}

function mapRecognitionError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission denied. Please allow microphone access in your browser settings.';
    case 'audio-capture':
      return 'No microphone was found on this device. Connect a microphone and try again.';
    case 'no-speech':
      return 'No speech detected. Speak clearly near your microphone and try again.';
    case 'network':
      return 'Network failure occurred during speech recognition. Please check your connection.';
    case 'language-not-supported':
      return 'Selected speech recognition language is not supported by this browser.';
    default:
      return `Speech recognition error (${code || 'unknown'}). Please try again.`;
  }
}

export interface UseVoiceModuleOptions {
  onAvatarStateChange?: (state: AvatarAnimationState) => void;
}

export function useVoiceModule(options: UseVoiceModuleOptions = {}) {
  const { onAvatarStateChange } = options;

  const [voiceConfig, setVoiceConfig] = useState<VoiceConfigResponse | null>(null);
  const [settings, setSettings] = useState<VoiceSettings>(() => loadSavedVoiceSettings());
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>('idle');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [transcriptPreview, setTranscriptPreview] = useState('');
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('idle');
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [activeSpokenText, setActiveSpokenText] = useState('');
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const idleReleaseTimerRef = useRef<number | null>(null);
  const intentionalCancelRef = useRef(false);
  const intentionalStopSpeechRef = useRef(false);
  const hadRecognitionErrorRef = useRef(false);
  const finalTranscriptRef = useRef('');
  const interimTranscriptRef = useRef('');
  const lipSyncSignalRef = useRef<LiveLipSyncSignal>({
    level: 0,
    text: '',
    currentWord: '',
    wordUpdatedAt: 0,
    playbackStatus: 'idle',
    animationState: 'idle',
  });

  const browserSttSupported = Boolean(getSpeechRecognitionCtor());
  const browserTtsSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const sttSupported = browserSttSupported || Boolean(voiceConfig?.stt.cloudConfigured);
  const ttsSupported = browserTtsSupported || Boolean(voiceConfig?.tts.cloudConfigured);

  useEffect(() => {
    let active = true;
    apiFetch<VoiceConfigResponse>('/api/voice/config')
      .then((cfg) => {
        if (active) setVoiceConfig(cfg);
      })
      .catch(() => {
        // Non-fatal: browser Web Speech capabilities remain available
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!browserTtsSupported) return;
    const synth = window.speechSynthesis;

    const loadVoices = () => {
      const voices = synth.getVoices();
      setAvailableVoices(voices);
    };

    loadVoices();
    synth.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      synth.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [browserTtsSupported]);

  const updateSettings = useCallback((patch: Partial<VoiceSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(VOICE_SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      if (audioRef.current && patch.ttsSpeed !== undefined) {
        audioRef.current.playbackRate = next.ttsSpeed;
      }
      return next;
    });
  }, []);

  const cleanupMediaTracks = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const cleanupAudioElement = useCallback(() => {
    if (analyserRafRef.current !== null) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    lipSyncSignalRef.current.level = 0;
    lipSyncSignalRef.current.currentWord = '';
  }, []);

  const stopPlayback = useCallback(() => {
    intentionalStopSpeechRef.current = true;
    if (idleReleaseTimerRef.current !== null) {
      window.clearTimeout(idleReleaseTimerRef.current);
      idleReleaseTimerRef.current = null;
    }
    if (browserTtsSupported) {
      window.speechSynthesis.cancel();
    }
    cleanupAudioElement();
    lipSyncSignalRef.current.playbackStatus = 'idle';
    lipSyncSignalRef.current.text = '';
    setPlaybackStatus('idle');
    setSpeakingMessageId(null);
    setActiveSpokenText('');
    onAvatarStateChange?.('idle');
  }, [browserTtsSupported, cleanupAudioElement, onAvatarStateChange]);

  const pausePlayback = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setPlaybackStatus('paused');
      onAvatarStateChange?.('idle');
      return;
    }
    if (browserTtsSupported && window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
      window.speechSynthesis.pause();
      setPlaybackStatus('paused');
      onAvatarStateChange?.('idle');
    }
  }, [browserTtsSupported, onAvatarStateChange]);

  const resumePlayback = useCallback(() => {
    if (audioRef.current && audioRef.current.paused) {
      void audioRef.current.play().catch(() => {
        setPlaybackStatus('error');
        setVoiceError('Unable to resume audio playback.');
      });
      setPlaybackStatus('playing');
      onAvatarStateChange?.('speaking');
      return;
    }
    if (browserTtsSupported && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setPlaybackStatus('playing');
      onAvatarStateChange?.('speaking');
    }
  }, [browserTtsSupported, onAvatarStateChange]);

  const speakText = useCallback(
    async (
      rawText: string,
      speakOptions?: { messageId?: string; languageHint?: string; isAutoSpeak?: boolean }
    ) => {
      const cleaned = cleanSpeechText(rawText);
      if (!cleaned) {
        onAvatarStateChange?.('idle');
        return;
      }
      if (speakOptions?.isAutoSpeak && settingsRef.current.muted) {
        onAvatarStateChange?.('idle');
        return;
      }

      stopPlayback();
      intentionalStopSpeechRef.current = false;
      setVoiceError(null);
      setActiveSpokenText(cleaned);
      setSpeakingMessageId(speakOptions?.messageId ?? null);

      const currentSettings = settingsRef.current;
      const targetLang = resolveTargetLang(
        speakOptions?.languageHint,
        currentSettings.speechLocale
      );

      // Use cloud TTS when explicitly configured on backend
      if (voiceConfig?.tts.cloudConfigured && voiceConfig.tts.provider !== 'web-speech') {
        try {
          setPlaybackStatus('loading');
          const res = await fetch(buildApiUrl('/api/voice/tts'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: cleaned.slice(0, 4000),
              language: targetLang,
              speed: currentSettings.ttsSpeed,
              voiceId: currentSettings.selectedVoiceURI || undefined,
            }),
          });

          if (!res.ok) {
            const payload = (await res.json().catch(() => null)) as {
              error?: { message?: string };
            } | null;
            throw new ApiClientError(
              payload?.error?.message ?? `Cloud TTS error (${res.status})`,
              res.status
            );
          }

          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          audioUrlRef.current = url;
          const audio = new Audio(url);
          audio.playbackRate = currentSettings.ttsSpeed;
          audioRef.current = audio;

          audio.onplay = () => {
            lipSyncSignalRef.current.playbackStatus = 'playing';
            lipSyncSignalRef.current.text = cleaned;
            setPlaybackStatus('playing');
            onAvatarStateChange?.('speaking');

            try {
              const AudioCtx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext?: typeof AudioContext })
                  .webkitAudioContext;
              if (AudioCtx && !audioContextRef.current) {
                const ctx = new AudioCtx();
                const src = ctx.createMediaElementSource(audio);
                const analyser = ctx.createAnalyser();
                analyser.fftSize = 256;
                src.connect(analyser);
                analyser.connect(ctx.destination);
                audioContextRef.current = ctx;

                const data = new Uint8Array(analyser.fftSize);
                const words = cleaned.split(/\s+/).filter(Boolean);
                const sample = () => {
                  if (!audioRef.current || audioRef.current.paused || audioRef.current.ended) {
                    lipSyncSignalRef.current.level = 0;
                    return;
                  }
                  analyser.getByteTimeDomainData(data);
                  let sumSq = 0;
                  for (let i = 0; i < data.length; i += 1) {
                    const norm = ((data[i] ?? 128) - 128) / 128;
                    sumSq += norm * norm;
                  }
                  const rms = Math.sqrt(sumSq / data.length);
                  lipSyncSignalRef.current.level = Math.min(1, rms * 3.8);
                  if (words.length > 0 && audio.duration > 0) {
                    const ratio = Math.min(0.999, audio.currentTime / audio.duration);
                    lipSyncSignalRef.current.currentWord =
                      words[Math.floor(ratio * words.length)] ?? '';
                    lipSyncSignalRef.current.wordUpdatedAt = performance.now();
                  }
                  analyserRafRef.current = requestAnimationFrame(sample);
                };
                analyserRafRef.current = requestAnimationFrame(sample);
              }
            } catch {
              // Fallback rhythmic envelope handles environments blocking WebAudio graph
            }
          };
          audio.onpause = () => {
            if (!intentionalStopSpeechRef.current && !audio.ended) {
              lipSyncSignalRef.current.playbackStatus = 'paused';
              lipSyncSignalRef.current.level = 0;
              setPlaybackStatus('paused');
              onAvatarStateChange?.('idle');
            }
          };
          audio.onended = () => {
            lipSyncSignalRef.current.playbackStatus = 'idle';
            lipSyncSignalRef.current.level = 0;
            lipSyncSignalRef.current.text = '';
            lipSyncSignalRef.current.currentWord = '';
            setPlaybackStatus('idle');
            setSpeakingMessageId(null);
            setActiveSpokenText('');
            onAvatarStateChange?.('idle');
            cleanupAudioElement();
          };
          audio.onerror = () => {
            if (intentionalStopSpeechRef.current) return;
            setPlaybackStatus('error');
            setVoiceError('Audio playback failed while playing synthesized speech.');
            onAvatarStateChange?.('idle');
            cleanupAudioElement();
          };

          await audio.play();
          return;
        } catch (err) {
          setPlaybackStatus('error');
          setVoiceError(
            err instanceof Error
              ? err.message
              : 'Cloud TTS provider failed to generate audio.'
          );
          onAvatarStateChange?.('idle');
          return;
        }
      }

      if (!browserTtsSupported) {
        setPlaybackStatus('error');
        setVoiceError(
          'Text-to-speech is not supported in this browser. Configure OpenAI or ElevenLabs TTS on the backend.'
        );
        return;
      }

      try {
        const synth = window.speechSynthesis;
        const voices = availableVoices.length > 0 ? availableVoices : synth.getVoices();
        const utterance = new SpeechSynthesisUtterance(cleaned);
        utterance.rate = currentSettings.ttsSpeed;
        utterance.lang = targetLang;

        const explicitVoice = currentSettings.selectedVoiceURI
          ? voices.find((v) => v.voiceURI === currentSettings.selectedVoiceURI)
          : undefined;
        const langPrefix = (targetLang.split('-')[0] ?? 'en').toLowerCase();
        const matchedVoice =
          explicitVoice ??
          voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ??
          voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) ??
          voices.find((v) => v.default);

        if (matchedVoice) {
          utterance.voice = matchedVoice;
          utterance.lang = matchedVoice.lang;
        }

        utterance.onstart = () => {
          lipSyncSignalRef.current.playbackStatus = 'playing';
          lipSyncSignalRef.current.text = cleaned;
          lipSyncSignalRef.current.wordUpdatedAt = performance.now();
          setPlaybackStatus('playing');
          onAvatarStateChange?.('speaking');
        };
        utterance.onboundary = (evt: SpeechSynthesisEvent) => {
          const start = typeof evt.charIndex === 'number' ? evt.charIndex : 0;
          const rest = cleaned.slice(start);
          const match = rest.match(/^\S+/);
          if (match?.[0]) {
            lipSyncSignalRef.current.currentWord = match[0];
            lipSyncSignalRef.current.wordUpdatedAt = performance.now();
            lipSyncSignalRef.current.level = 0.72;
          }
        };
        utterance.onpause = () => {
          lipSyncSignalRef.current.playbackStatus = 'paused';
          lipSyncSignalRef.current.level = 0;
          setPlaybackStatus('paused');
          onAvatarStateChange?.('idle');
        };
        utterance.onresume = () => {
          lipSyncSignalRef.current.playbackStatus = 'playing';
          setPlaybackStatus('playing');
          onAvatarStateChange?.('speaking');
        };
        utterance.onend = () => {
          lipSyncSignalRef.current.playbackStatus = 'idle';
          lipSyncSignalRef.current.level = 0;
          lipSyncSignalRef.current.text = '';
          lipSyncSignalRef.current.currentWord = '';
          setPlaybackStatus('idle');
          setSpeakingMessageId(null);
          setActiveSpokenText('');
          onAvatarStateChange?.('idle');
        };
        utterance.onerror = (evt) => {
          if (
            intentionalStopSpeechRef.current ||
            evt.error === 'interrupted' ||
            evt.error === 'canceled'
          ) {
            return;
          }
          if (speakOptions?.isAutoSpeak && evt.error === 'not-allowed') {
            setPlaybackStatus('idle');
            onAvatarStateChange?.('idle');
            return;
          }
          setPlaybackStatus('error');
          setVoiceError(
            `Audio playback failed (${evt.error || 'synthesis error'}). Verify system audio output.`
          );
          onAvatarStateChange?.('idle');
        };

        setPlaybackStatus('loading');
        synth.speak(utterance);
      } catch {
        setPlaybackStatus('error');
        setVoiceError('Unable to start browser speech synthesis.');
        onAvatarStateChange?.('idle');
      }
    },
    [
      availableVoices,
      browserTtsSupported,
      cleanupAudioElement,
      onAvatarStateChange,
      stopPlayback,
      voiceConfig,
    ]
  );

  const startRecording = useCallback(
    async (localeOverride?: string) => {
      stopPlayback();
      setVoiceError(null);
      setInterimTranscript('');
      setTranscriptPreview('');
      finalTranscriptRef.current = '';
      interimTranscriptRef.current = '';
      intentionalCancelRef.current = false;
      hadRecognitionErrorRef.current = false;

      const targetLocale = localeOverride ?? settingsRef.current.speechLocale;
      if (localeOverride && localeOverride !== settingsRef.current.speechLocale) {
        updateSettings({ speechLocale: localeOverride });
      }

      // Cloud STT path when configured
      if (voiceConfig?.stt.cloudConfigured && voiceConfig.stt.provider !== 'web-speech') {
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
          setRecordingStatus('error');
          setVoiceError('Audio recording is not supported in this browser.');
          return;
        }
        try {
          setRecordingStatus('requesting_permission');
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          mediaStreamRef.current = stream;

          const recorder = new MediaRecorder(stream);
          mediaRecorderRef.current = recorder;
          const chunks: BlobPart[] = [];

          recorder.ondataavailable = (event) => {
            if (event.data.size > 0) chunks.push(event.data);
          };

          recorder.onstop = async () => {
            cleanupMediaTracks();
            mediaRecorderRef.current = null;
            if (intentionalCancelRef.current) {
              setRecordingStatus('idle');
              onAvatarStateChange?.('idle');
              return;
            }
            if (chunks.length === 0) {
              setRecordingStatus('error');
              setVoiceError('No audio captured. Please speak clearly and try again.');
              onAvatarStateChange?.('idle');
              return;
            }

            try {
              setRecordingStatus('transcribing');
              const audioBlob = new Blob(chunks, {
                type: recorder.mimeType || 'audio/webm',
              });
              const formData = new FormData();
              formData.append('audio', audioBlob, 'voice-input.webm');
              formData.append('language', targetLocale.split('-')[0] ?? 'en');

              const res = await fetch(buildApiUrl('/api/voice/stt'), {
                method: 'POST',
                headers: { 'X-Voice-Consent': 'transient-only' },
                body: formData,
              });
              const payload = (await res.json().catch(() => null)) as {
                text?: string;
                provider?: string;
                error?: { message?: string };
              } | null;
              if (!res.ok) {
                throw new ApiClientError(
                  payload?.error?.message ?? `Transcription error (${res.status})`,
                  res.status
                );
              }
              const result = {
                text: payload?.text ?? '',
                provider: payload?.provider ?? voiceConfig.stt.provider,
              };
              if (!result.text.trim()) {
                setRecordingStatus('error');
                setVoiceError('No speech detected in the recorded audio.');
                onAvatarStateChange?.('idle');
                return;
              }
              setTranscriptPreview(result.text.trim());
              setRecordingStatus('preview');
              onAvatarStateChange?.('idle');
            } catch (err) {
              setRecordingStatus('error');
              setVoiceError(
                err instanceof Error ? err.message : 'Cloud transcription failed.'
              );
              onAvatarStateChange?.('idle');
            }
          };

          recorder.start();
          setRecordingStatus('recording');
          onAvatarStateChange?.('listening');
        } catch (err) {
          cleanupMediaTracks();
          setRecordingStatus('error');
          const domErr = err as DOMException | undefined;
          if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
            setVoiceError(mapRecognitionError('not-allowed'));
          } else if (domErr?.name === 'NotFoundError') {
            setVoiceError(mapRecognitionError('audio-capture'));
          } else {
            setVoiceError('Unable to access microphone for recording.');
          }
          onAvatarStateChange?.('idle');
        }
        return;
      }

      // Browser Web Speech API path
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setRecordingStatus('error');
        setVoiceError(
          'Voice recognition is not supported in this browser. Use Chrome/Edge or configure Whisper STT on the backend.'
        );
        return;
      }

      try {
        setRecordingStatus('requesting_permission');
        // Prompt mic permission up-front when mediaDevices is available so denied errors are explicit
        if (navigator.mediaDevices?.getUserMedia) {
          try {
            const probeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            probeStream.getTracks().forEach((t) => t.stop());
          } catch (permErr) {
            const domErr = permErr as DOMException | undefined;
            if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
              setRecordingStatus('error');
              setVoiceError(mapRecognitionError('not-allowed'));
              onAvatarStateChange?.('idle');
              return;
            }
            if (domErr?.name === 'NotFoundError') {
              setRecordingStatus('error');
              setVoiceError(mapRecognitionError('audio-capture'));
              onAvatarStateChange?.('idle');
              return;
            }
          }
        }

        const recognition = new Ctor();
        recognitionRef.current = recognition;
        recognition.lang = targetLocale;
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => {
          setRecordingStatus('recording');
          onAvatarStateChange?.('listening');
        };

        recognition.onresult = (event) => {
          let finalized = finalTranscriptRef.current;
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const segment = event.results[i];
            if (!segment) continue;
            const piece = segment[0]?.transcript ?? '';
            if (segment.isFinal) {
              finalized = `${finalized} ${piece}`.trim();
            } else {
              interim = `${interim} ${piece}`.trim();
            }
          }
          finalTranscriptRef.current = finalized;
          const combined = `${finalized} ${interim}`.trim();
          interimTranscriptRef.current = combined;
          setInterimTranscript(combined);
        };

        recognition.onerror = (event) => {
          if (intentionalCancelRef.current || event.error === 'aborted') {
            return;
          }
          hadRecognitionErrorRef.current = true;
          setRecordingStatus('error');
          setVoiceError(mapRecognitionError(event.error));
          onAvatarStateChange?.('idle');
        };

        recognition.onend = () => {
          recognitionRef.current = null;
          onAvatarStateChange?.('idle');
          if (intentionalCancelRef.current || hadRecognitionErrorRef.current) {
            return;
          }
          const combined = (
            finalTranscriptRef.current || interimTranscriptRef.current
          ).trim();
          if (!combined) {
            setRecordingStatus('error');
            setVoiceError(mapRecognitionError('no-speech'));
            return;
          }
          interimTranscriptRef.current = '';
          setInterimTranscript('');
          setTranscriptPreview(combined);
          setRecordingStatus('preview');
        };

        recognition.start();
      } catch {
        setRecordingStatus('error');
        setVoiceError('Unable to initialize browser speech recognition.');
        onAvatarStateChange?.('idle');
      }
    },
    [
      cleanupMediaTracks,
      onAvatarStateChange,
      stopPlayback,
      updateSettings,
      voiceConfig,
    ]
  );

  const stopRecording = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const cancelRecording = useCallback(() => {
    intentionalCancelRef.current = true;
    if (recognitionRef.current) {
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    cleanupMediaTracks();
    finalTranscriptRef.current = '';
    setInterimTranscript('');
    setTranscriptPreview('');
    setVoiceError(null);
    setRecordingStatus('idle');
    onAvatarStateChange?.('idle');
  }, [cleanupMediaTracks, onAvatarStateChange]);

  const discardPreview = useCallback(() => {
    setTranscriptPreview('');
    setInterimTranscript('');
    setVoiceError(null);
    setRecordingStatus('idle');
  }, []);

  const dismissVoiceError = useCallback(() => {
    setVoiceError(null);
    setRecordingStatus((prev) => (prev === 'error' ? 'idle' : prev));
    setPlaybackStatus((prev) => (prev === 'error' ? 'idle' : prev));
  }, []);

  const toggleMute = useCallback(() => {
    const nextMuted = !settingsRef.current.muted;
    if (nextMuted) {
      stopPlayback();
    }
    updateSettings({
      muted: nextMuted,
      autoSpeakResponses: !nextMuted,
    });
  }, [stopPlayback, updateSettings]);

  const handleAssistantMessageComplete = useCallback(
    (msg: ChatMessage) => {
      if (idleReleaseTimerRef.current !== null) {
        window.clearTimeout(idleReleaseTimerRef.current);
        idleReleaseTimerRef.current = null;
      }

      if (
        !settingsRef.current.muted &&
        settingsRef.current.autoSpeakResponses &&
        msg.content.trim()
      ) {
        void speakText(msg.content, {
          messageId: msg.id,
          languageHint: msg.detectedLanguage,
          isAutoSpeak: true,
        });
        return;
      }

      onAvatarStateChange?.('idle');
    },
    [onAvatarStateChange, speakText]
  );

  useEffect(() => {
    return () => {
      intentionalCancelRef.current = true;
      intentionalStopSpeechRef.current = true;
      recognitionRef.current?.abort();
      if (browserTtsSupported) {
        window.speechSynthesis.cancel();
      }
      cleanupMediaTracks();
      cleanupAudioElement();
    };
  }, [browserTtsSupported, cleanupAudioElement, cleanupMediaTracks]);

  return {
    voiceConfig,
    settings,
    updateSettings,
    recordingStatus,
    interimTranscript,
    transcriptPreview,
    setTranscriptPreview,
    playbackStatus,
    speakingMessageId,
    activeSpokenText,
    availableVoices,
    voiceError,
    sttSupported,
    ttsSupported,
    speechLocales: voiceConfig?.stt.supportedLocales ?? SPEECH_LOCALES,
    lipSyncSignalRef,
    isMuted: Boolean(settings.muted),
    toggleMute,
    startRecording,
    stopRecording,
    cancelRecording,
    discardPreview,
    speakText,
    pausePlayback,
    resumePlayback,
    stopPlayback,
    dismissVoiceError,
    handleAssistantMessageComplete,
  };
}
