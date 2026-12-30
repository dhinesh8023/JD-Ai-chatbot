import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import {
  Mic,
  Pause,
  Play,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import type {
  AvatarAnimationState,
  AvatarAssetConfig,
  AvatarDisplayMode,
  AvatarState,
  ChatMessage,
  PlaybackStatus,
  RecordingStatus,
} from '@jd-ai/shared';
import { Badge, Card, ErrorBanner, LoadingSpinner, StatusPill } from '@jd-ai/ui';
import { buildApiUrl } from '../../config/env';
import type { LiveLipSyncSignal } from './lipSyncEngine';

const ThreeTalkingPortrait = lazy(() =>
  import('./ThreeTalkingPortrait').then((m) => ({ default: m.ThreeTalkingPortrait }))
);

export interface AvatarStageProps {
  avatarState: AvatarState;
  assetConfig: AvatarAssetConfig | null;
  configError: string | null;
  recordingStatus?: RecordingStatus;
  playbackStatus?: PlaybackStatus;
  speechLocale?: string;
  isMuted?: boolean;
  latestAssistantMessage?: ChatMessage | null;
  lipSyncSignalRef?: MutableRefObject<LiveLipSyncSignal>;
  onDisplayModeChange?: (mode: AvatarDisplayMode) => void;
  onAnimationStateChange?: (state: AvatarAnimationState) => void;
  onPlayLatestResponse?: () => void;
  onPauseSpeech?: () => void;
  onResumeSpeech?: () => void;
  onStopSpeech?: () => void;
  onToggleMute?: () => void;
}

const STATE_LABELS: Record<AvatarAnimationState, string> = {
  idle: 'Idle • Blink & Gaze',
  listening: 'Listening • Mic Active',
  thinking: 'Thinking • Gemini + RAG',
  speaking: 'Speaking • Lip-Sync Active',
};

function resolvePhotoUrl(raw: string | null | undefined): string {
  const fallback = '/assets/portrait/dhinesh-portrait.jpg';
  if (!raw || !raw.trim()) return fallback;
  const trimmed = raw.trim();
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/api/')) return buildApiUrl(trimmed);
  return trimmed;
}

export function AvatarStage({
  avatarState,
  assetConfig,
  configError,
  recordingStatus = 'idle',
  playbackStatus = 'idle',
  speechLocale = 'en-IN',
  isMuted = false,
  latestAssistantMessage = null,
  lipSyncSignalRef,
  onPlayLatestResponse,
  onPauseSpeech,
  onResumeSpeech,
  onStopSpeech,
  onToggleMute,
}: AvatarStageProps) {
  const { animationState } = avatarState;
  const [portraitReady, setPortraitReady] = useState(false);
  const [renderNotice, setRenderNotice] = useState<string | null>(null);

  const fallbackSignalRef = useRef<LiveLipSyncSignal>({
    level: 0,
    text: '',
    currentWord: '',
    wordUpdatedAt: 0,
    playbackStatus,
    animationState,
  });
  const activeLipSyncRef = lipSyncSignalRef ?? fallbackSignalRef;

  useEffect(() => {
    activeLipSyncRef.current.animationState = animationState;
    activeLipSyncRef.current.playbackStatus = playbackStatus;
  }, [activeLipSyncRef, animationState, playbackStatus]);

  const photoUrl = useMemo(
    () => resolvePhotoUrl(assetConfig?.realPhotoUrl),
    [assetConfig?.realPhotoUrl]
  );

  const handlePortraitReady = useCallback(() => {
    setPortraitReady(true);
    setRenderNotice(null);
  }, []);

  const handleFallbackError = useCallback((message: string) => {
    setRenderNotice(message);
  }, []);

  // Only show speaking visuals when actual TTS audio is actively playing after an AI reply
  const isActivelySpeaking =
    playbackStatus === 'playing' && animationState === 'speaking';
  const isPaused = playbackStatus === 'paused';
  const isPlayingOrLoading =
    playbackStatus === 'playing' || playbackStatus === 'loading';
  const canPlay =
    isPaused || (Boolean(latestAssistantMessage?.content.trim()) && !isPlayingOrLoading);

  const handlePrimaryPlay = () => {
    if (isPaused) {
      onResumeSpeech?.();
    } else if (latestAssistantMessage?.content.trim()) {
      onPlayLatestResponse?.();
    }
  };

  return (
    <Card glow className="flex flex-col h-full p-3 sm:p-5 min-w-0">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-white/10">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-semibold text-white">
              3D Talking Personal Photo
            </h2>
            <Badge
              tone={
                isActivelySpeaking
                  ? 'magenta'
                  : recordingStatus === 'recording'
                    ? 'emerald'
                    : isMuted
                      ? 'gold'
                      : 'purple'
              }
            >
              {isActivelySpeaking
                ? 'Speaking Live'
                : recordingStatus === 'recording'
                  ? 'Listening Live'
                  : isMuted
                    ? 'Muted'
                    : 'Identity Ready'}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">
            Dhinesh Jayavel • 3D depth portrait, natural blink, gaze &amp; TTS lip-sync
          </p>
        </div>
      </div>

      {configError ? (
        <div className="mt-3">
          <ErrorBanner title="Portrait Config" message={configError} />
        </div>
      ) : null}

      {/* 3D Talking Portrait Stage */}
      <div className="relative mt-3.5 h-[310px] sm:h-[380px] xl:flex-1 xl:min-h-[400px] rounded-2xl border border-white/[0.09] bg-gradient-to-b from-[#151521] via-[#0d0d15] to-[#07070B] overflow-hidden flex items-center justify-center">
        {/* Ambient state ring */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
            isActivelySpeaking
              ? 'ring-2 ring-inset ring-fuchsia-500/45 shadow-[inset_0_0_55px_rgba(236,72,153,0.22)]'
              : animationState === 'listening'
                ? 'ring-2 ring-inset ring-emerald-400/45 shadow-[inset_0_0_45px_rgba(16,185,129,0.18)]'
                : animationState === 'thinking'
                  ? 'ring-2 ring-inset ring-amber-400/40 shadow-[inset_0_0_45px_rgba(245,158,11,0.16)]'
                  : ''
          }`}
        />

        <div className="relative z-10 h-full w-full">
          <Suspense
            fallback={
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-4">
                <LoadingSpinner label="Loading 3D Talking Portrait..." />
              </div>
            }
          >
            <ThreeTalkingPortrait
              photoUrl={photoUrl}
              landmarks={assetConfig?.landmarks}
              animationState={animationState}
              lipSyncSignalRef={activeLipSyncRef}
              onReady={handlePortraitReady}
              onFallbackError={handleFallbackError}
            />
          </Suspense>

          {!portraitReady && !renderNotice ? (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#09090F]/50 backdrop-blur-[2px]">
              <LoadingSpinner label="Calibrating 3D Portrait Depth..." />
            </div>
          ) : null}

          {renderNotice ? (
            <div className="absolute inset-x-3 top-12 rounded-xl border border-amber-400/35 bg-amber-950/75 px-3 py-1.5 text-[11px] text-amber-100 backdrop-blur-md">
              {renderNotice}
            </div>
          ) : null}
        </div>

        {/* Top-left Cognitive State Overlay */}
        <div className="pointer-events-none absolute top-3 left-3 z-20">
          <StatusPill
            label={STATE_LABELS[animationState]}
            state={
              animationState === 'thinking'
                ? 'warning'
                : isActivelySpeaking || animationState === 'listening'
                  ? 'ready'
                  : 'idle'
            }
          />
        </div>

        {/* Top-right Speaking Waveform Overlay */}
        {isActivelySpeaking ? (
          <div
            aria-label="Portrait speaking audio visualizer"
            className="pointer-events-none absolute top-3 right-3 z-20 inline-flex items-end gap-1 rounded-full border border-fuchsia-400/40 bg-black/65 px-2.5 py-1.5 backdrop-blur-md"
          >
            <span className="w-1 h-2 rounded-full bg-fuchsia-400 animate-pulse" />
            <span className="w-1 h-3.5 rounded-full bg-amber-300 animate-pulse [animation-delay:120ms]" />
            <span className="w-1 h-2.5 rounded-full bg-violet-300 animate-pulse [animation-delay:240ms]" />
            <span className="w-1 h-3.5 rounded-full bg-fuchsia-400 animate-pulse [animation-delay:360ms]" />
          </div>
        ) : null}

        {/* Bottom Caption & Calibration Bar */}
        <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 z-20 flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-zinc-300 bg-black/55 backdrop-blur-md border border-white/[0.08] rounded-lg px-2.5 py-1">
          <span className="truncate">
            Dhinesh Jayavel • 3D Talking Photo (Drag to tilt)
          </span>
          <span className="font-mono text-fuchsia-300/95 shrink-0">
            <Sparkles className="inline h-3 w-3 mr-1" />
            {isMuted ? 'audio: muted' : 'lipSync: ready'}
          </span>
        </div>
      </div>

      {/* Play, Pause, Stop & Mute Controls */}
      <div className="mt-3.5 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!canPlay}
              onClick={handlePrimaryPlay}
              aria-label={
                isPaused ? 'Resume AI response speech' : 'Play latest AI response'
              }
              title={
                latestAssistantMessage
                  ? isPaused
                    ? 'Resume speech'
                    : 'Speak latest AI response'
                  : 'Send a message first — portrait speaks after an AI reply'
              }
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm shadow-fuchsia-500/20 transition hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{isPaused ? 'Resume' : 'Play'}</span>
            </button>

            <button
              type="button"
              disabled={playbackStatus !== 'playing'}
              onClick={onPauseSpeech}
              aria-label="Pause portrait speech"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Pause</span>
            </button>

            {playbackStatus === 'playing' || playbackStatus === 'paused' ? (
              <button
                type="button"
                onClick={onStopSpeech}
                aria-label="Stop portrait speech"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-500/25"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-pressed={isMuted}
            aria-label={isMuted ? 'Unmute portrait voice' : 'Mute portrait voice'}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              isMuted
                ? 'border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
            }`}
          >
            {isMuted ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
            <span>{isMuted ? 'Muted' : 'Sound On'}</span>
          </button>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.025] px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2 text-zinc-300">
            <Waves className="h-4 w-4 text-violet-400 shrink-0" />
            <span className="truncate">Gemini Voice &amp; Lip-Sync</span>
          </div>
          <div className="flex items-center gap-2 text-zinc-400 shrink-0">
            <Mic
              className={`h-3.5 w-3.5 ${
                recordingStatus === 'recording' ? 'text-emerald-400 animate-pulse' : ''
              }`}
            />
            <span className="text-[11px] font-mono text-zinc-300">
              {recordingStatus === 'recording'
                ? `Listening (${speechLocale})`
                : isActivelySpeaking
                  ? 'Speaking AI Reply'
                  : isPaused
                    ? 'Speech Paused'
                    : isMuted
                      ? 'Muted (Click Play or Unmute)'
                      : playbackStatus === 'loading'
                        ? 'Preparing Voice...'
                        : latestAssistantMessage
                          ? `Ready (${speechLocale})`
                          : 'Awaiting AI Reply'}
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
}
