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
  Box,
  Camera,
  Mic,
  Sparkles,
  UserCheck,
  Volume2,
  Waves,
} from 'lucide-react';
import type {
  AvatarAnimationState,
  AvatarAssetConfig,
  AvatarDisplayMode,
  AvatarState,
  PlaybackStatus,
  RecordingStatus,
} from '@jd-ai/shared';
import { Badge, Card, ErrorBanner, LoadingSpinner, StatusPill } from '@jd-ai/ui';
import { buildApiUrl } from '../../config/env';
import type { LiveLipSyncSignal } from './lipSyncEngine';

const ThreeAvatarCanvas = lazy(() =>
  import('./ThreeAvatarCanvas').then((m) => ({ default: m.ThreeAvatarCanvas }))
);

export interface AvatarStageProps {
  avatarState: AvatarState;
  assetConfig: AvatarAssetConfig | null;
  configError: string | null;
  recordingStatus?: RecordingStatus;
  playbackStatus?: PlaybackStatus;
  speechLocale?: string;
  lipSyncSignalRef?: MutableRefObject<LiveLipSyncSignal>;
  onDisplayModeChange: (mode: AvatarDisplayMode) => void;
  onAnimationStateChange: (state: AvatarAnimationState) => void;
}

const STATE_LABELS: Record<AvatarAnimationState, string> = {
  idle: 'Idle • Breathing & Blinking',
  listening: 'Listening • Mic Active',
  thinking: 'Thinking • RAG Processing',
  speaking: 'Speaking • Lip-Sync Active',
};

function resolveAssetUrl(raw: string | null | undefined): string | null {
  if (!raw || !raw.trim()) return null;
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
  lipSyncSignalRef,
  onDisplayModeChange,
  onAnimationStateChange,
}: AvatarStageProps) {
  const { displayMode, animationState } = avatarState;
  const [assetStatus, setAssetStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [assetDetail, setAssetDetail] = useState<string | null>(null);
  const [photoLoadError, setPhotoLoadError] = useState(false);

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

  const handleAssetStatusChange = useCallback(
    (status: 'loading' | 'ready' | 'fallback', detail?: string) => {
      setAssetStatus(status);
      setAssetDetail(detail ?? null);
    },
    []
  );

  const model3dUrl = useMemo(
    () =>
      resolveAssetUrl(assetConfig?.model3dUrl) ||
      '/assets/avatars/Business_Male_06.low.glb',
    [assetConfig?.model3dUrl]
  );

  const mobileModelUrl = useMemo(
    () =>
      resolveAssetUrl(assetConfig?.model3dMobileUrl) ||
      '/assets/avatars/Business_Male_06.low.glb',
    [assetConfig?.model3dMobileUrl]
  );

  const animationsUrl = useMemo(
    () =>
      resolveAssetUrl(assetConfig?.animationsUrl) ??
      '/assets/avatars/rocketbox-anims-male.glb',
    [assetConfig?.animationsUrl]
  );

  const realPhotoUrl = useMemo(
    () => resolveAssetUrl(assetConfig?.realPhotoUrl),
    [assetConfig?.realPhotoUrl]
  );

  useEffect(() => {
    setPhotoLoadError(false);
  }, [realPhotoUrl]);

  const isVoiceActive =
    recordingStatus === 'recording' ||
    playbackStatus === 'playing' ||
    playbackStatus === 'loading';

  return (
    <Card glow className="flex flex-col h-full p-3 sm:p-5 min-w-0">
      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-semibold text-white">
              Interactive AI Twin
            </h2>
            <Badge tone={isVoiceActive ? 'magenta' : 'gold'}>
              {playbackStatus === 'playing'
                ? 'Speaking Live'
                : recordingStatus === 'recording'
                  ? 'Listening Live'
                  : '3D Lip-Sync Ready'}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">
            {displayMode === '3d'
              ? 'Three.js Digital Human • Gaze, blink, viseme lip-sync & gestures'
              : 'Owner Portrait Mode • Real-time voice aura & equalizer sync'}
          </p>
        </div>

        <div
          className="inline-flex rounded-xl bg-black/40 p-1 border border-white/10"
          role="group"
          aria-label="Avatar display mode"
        >
          <button
            type="button"
            onClick={() => onDisplayModeChange('3d')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
              displayMode === '3d'
                ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-fuchsia-500/20'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Box className="h-3.5 w-3.5" />
            3D Avatar
          </button>
          <button
            type="button"
            onClick={() => onDisplayModeChange('photo')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
              displayMode === 'photo'
                ? 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-fuchsia-500/20'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Real Photo
          </button>
        </div>
      </div>

      {configError ? (
        <div className="mt-3">
          <ErrorBanner title="Avatar Config" message={configError} />
        </div>
      ) : null}

      {/* Visual Stage */}
      <div className="relative mt-4 h-[290px] sm:h-[360px] xl:flex-1 xl:min-h-[380px] rounded-2xl border border-white/[0.09] bg-gradient-to-b from-[#171726] via-[#0d0d15] to-[#07070B] overflow-hidden flex flex-col items-center justify-center">
        {/* Ambient state glow */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute h-52 w-52 sm:h-64 sm:w-64 rounded-full blur-3xl transition-all duration-700 motion-reduce:transition-none ${
            animationState === 'thinking'
              ? 'bg-amber-500/22 scale-110'
              : animationState === 'speaking'
                ? 'bg-fuchsia-500/28 scale-125'
                : animationState === 'listening'
                  ? 'bg-emerald-500/20 scale-110'
                  : 'bg-violet-600/18 scale-100'
          }`}
        />

        {displayMode === '3d' ? (
          <div className="relative z-10 h-full w-full">
            <Suspense
              fallback={
                <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-4">
                  <LoadingSpinner label="Initializing Three.js Digital Human..." />
                </div>
              }
            >
              <ThreeAvatarCanvas
                modelUrl={model3dUrl}
                mobileModelUrl={mobileModelUrl}
                animationsUrl={animationsUrl}
                animationState={animationState}
                lipSyncSignalRef={activeLipSyncRef}
                onSwitchToPhoto={() => onDisplayModeChange('photo')}
                onAssetStatusChange={handleAssetStatusChange}
              />
            </Suspense>

            {assetStatus === 'loading' ? (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#09090F]/70 backdrop-blur-sm">
                <LoadingSpinner label="Loading 3D Digital Human..." />
              </div>
            ) : null}

            {assetStatus === 'fallback' && assetDetail ? (
              <div className="absolute inset-x-4 top-4 rounded-xl border border-amber-400/35 bg-amber-950/75 px-3 py-2 text-xs text-amber-100 backdrop-blur-md">
                {assetDetail}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="relative z-10 flex h-full w-full flex-col items-center justify-center p-5 text-center">
            <div
              className={`relative flex h-36 w-36 sm:h-44 sm:w-44 items-center justify-center rounded-full border-2 overflow-hidden transition-all duration-500 ${
                animationState === 'speaking'
                  ? 'border-fuchsia-400 shadow-[0_0_55px_rgba(236,72,153,0.5)] scale-[1.03]'
                  : animationState === 'listening'
                    ? 'border-emerald-400 shadow-[0_0_50px_rgba(16,185,129,0.4)]'
                    : animationState === 'thinking'
                      ? 'border-amber-400 shadow-[0_0_45px_rgba(245,158,11,0.35)]'
                      : 'border-violet-400/50 shadow-[0_0_35px_rgba(124,58,237,0.28)]'
              }`}
            >
              {animationState === 'listening' ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-3 rounded-full border border-emerald-400/40 animate-ping"
                />
              ) : null}

              {realPhotoUrl && !photoLoadError ? (
                <img
                  src={realPhotoUrl}
                  alt="Dhinesh Jayavel portrait"
                  onError={() => setPhotoLoadError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#1f1833] via-[#131320] to-[#0a0a12] px-4">
                  <UserCheck className="h-9 w-9 text-amber-300" />
                  <span className="mt-1.5 font-display text-lg font-bold tracking-wide text-white">
                    DJ
                  </span>
                  <span className="text-[10px] text-zinc-400">
                    Dhinesh Jayavel
                  </span>
                </div>
              )}
            </div>

            {animationState === 'speaking' ? (
              <div
                className="mt-4 flex items-end gap-1 h-4"
                aria-label="Voice speaking visualizer"
              >
                <span className="w-1 h-2 rounded-full bg-fuchsia-400 animate-pulse" />
                <span className="w-1 h-4 rounded-full bg-amber-300 animate-pulse [animation-delay:120ms]" />
                <span className="w-1 h-3 rounded-full bg-violet-300 animate-pulse [animation-delay:240ms]" />
                <span className="w-1 h-4 rounded-full bg-fuchsia-400 animate-pulse [animation-delay:360ms]" />
                <span className="w-1 h-2 rounded-full bg-amber-300 animate-pulse [animation-delay:480ms]" />
              </div>
            ) : null}

            <p className="mt-3 max-w-xs text-xs text-zinc-400 leading-relaxed">
              {realPhotoUrl && !photoLoadError
                ? 'Displaying Dhinesh Jayavel portrait synchronized with JD-AI voice output.'
                : 'No owner photograph uploaded yet. Upload your real portrait in Admin Dashboard -> Avatar & Media, or switch back to the 3D Avatar.'}
            </p>
          </div>
        )}

        {/* Top-left Cognitive State Overlay */}
        <div className="pointer-events-none absolute top-3 left-3 z-20">
          <StatusPill
            label={STATE_LABELS[animationState]}
            state={
              animationState === 'thinking'
                ? 'warning'
                : animationState === 'speaking' || animationState === 'listening'
                  ? 'ready'
                  : 'idle'
            }
          />
        </div>

        {/* Bottom corner spec & attribution badge */}
        <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] text-zinc-400 bg-black/45 backdrop-blur-sm border border-white/[0.06] rounded-lg px-2.5 py-1">
          <span className="truncate">
            {displayMode === '3d'
              ? '3D Human Rig (MIT Rocketbox) • Drag to orbit'
              : realPhotoUrl && !photoLoadError
                ? 'Asset: Owner Real Portrait'
                : 'Portrait Placeholder • Upload in Admin'}
          </span>
          <span className="font-mono text-fuchsia-300/90 shrink-0">
            <Sparkles className="inline h-3 w-3 mr-1" />
            lipSync: {assetConfig?.lipSyncSupported ? 'on' : 'sync'}
          </span>
        </div>
      </div>

      {/* State & Voice Interface Bar */}
      <div className="mt-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
            Avatar State Preview
          </span>
          <div className="flex flex-wrap gap-1.5">
            {(['idle', 'listening', 'thinking', 'speaking'] as AvatarAnimationState[]).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onAnimationStateChange(st)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium capitalize border transition ${
                    animationState === st
                      ? 'border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-200'
                      : 'border-white/10 bg-white/5 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {st}
                </button>
              )
            )}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-zinc-300">
            <Waves className="h-4 w-4 text-violet-400" />
            <span>Voice &amp; Lip-Sync Bridge</span>
          </div>
          <div className="flex items-center gap-2 text-zinc-400">
            <Mic
              className={`h-3.5 w-3.5 ${
                recordingStatus === 'recording' ? 'text-emerald-400 animate-pulse' : ''
              }`}
            />
            <Volume2
              className={`h-3.5 w-3.5 ${
                playbackStatus === 'playing' ? 'text-fuchsia-400 animate-pulse' : ''
              }`}
            />
            <span className="text-[11px] font-mono text-zinc-300">
              {recordingStatus === 'recording'
                ? `Listening (${speechLocale})`
                : playbackStatus === 'playing'
                  ? 'Speaking & Lip-Sync'
                  : playbackStatus === 'paused'
                    ? 'Speech Paused'
                    : `Connected (${speechLocale})`}
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
}
