import { Box, Camera, Mic, Sparkles, Volume2, Waves } from 'lucide-react';
import type {
  AvatarAnimationState,
  AvatarAssetConfig,
  AvatarDisplayMode,
  AvatarState,
  PlaybackStatus,
  RecordingStatus,
} from '@jd-ai/shared';
import { Badge, Card, ErrorBanner, StatusPill } from '@jd-ai/ui';

export interface AvatarStageProps {
  avatarState: AvatarState;
  assetConfig: AvatarAssetConfig | null;
  configError: string | null;
  recordingStatus?: RecordingStatus;
  playbackStatus?: PlaybackStatus;
  speechLocale?: string;
  onDisplayModeChange: (mode: AvatarDisplayMode) => void;
  onAnimationStateChange: (state: AvatarAnimationState) => void;
}

const STATE_LABELS: Record<AvatarAnimationState, string> = {
  idle: 'Idle • Standby',
  listening: 'Listening • Mic Active',
  thinking: 'Thinking • Processing RAG',
  speaking: 'Speaking • Voice Sync',
};

export function AvatarStage({
  avatarState,
  assetConfig,
  configError,
  recordingStatus = 'idle',
  playbackStatus = 'idle',
  speechLocale = 'en-IN',
  onDisplayModeChange,
  onAnimationStateChange,
}: AvatarStageProps) {
  const { displayMode, animationState } = avatarState;
  const isVoiceActive =
    recordingStatus === 'recording' ||
    playbackStatus === 'playing' ||
    playbackStatus === 'loading';

  return (
    <Card glow className="flex flex-col h-full p-3 sm:p-5 min-w-0">
      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-base font-semibold text-white">
              Interactive AI Twin
            </h2>
            <Badge tone={isVoiceActive ? 'magenta' : 'gold'}>
              {playbackStatus === 'playing'
                ? 'Speaking Live'
                : recordingStatus === 'recording'
                  ? 'Listening Live'
                  : 'Voice Sync Ready'}
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-zinc-400">
            Voice-synchronized twin stage • Ready for 3D .glb &amp; Real-Photo assets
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
      <div className="relative mt-4 flex-1 min-h-[240px] sm:min-h-[320px] rounded-2xl border border-white/[0.09] bg-gradient-to-b from-[#171726] via-[#0d0d15] to-[#07070B] overflow-hidden flex flex-col items-center justify-center p-4 sm:p-6">
        {/* Ambient lighting rings */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute h-48 w-48 sm:h-56 sm:w-56 rounded-full blur-3xl transition-all duration-700 motion-reduce:transition-none ${
            animationState === 'thinking'
              ? 'bg-amber-500/25 scale-110'
              : animationState === 'speaking'
                ? 'bg-fuchsia-500/30 scale-125'
                : animationState === 'listening'
                  ? 'bg-emerald-500/20 scale-110'
                  : 'bg-violet-600/20 scale-100'
          }`}
        />

        {/* Avatar Core Placeholder */}
        <div className="relative z-10 flex flex-col items-center text-center">
          <div
            className={`relative flex h-32 w-32 sm:h-40 sm:w-40 items-center justify-center rounded-full border transition-all duration-500 animate-float motion-reduce:animate-none ${
              animationState === 'speaking'
                ? 'border-fuchsia-400/80 bg-fuchsia-500/15 shadow-[0_0_55px_rgba(236,72,153,0.45)]'
                : animationState === 'listening'
                  ? 'border-emerald-400/75 bg-emerald-500/15 shadow-[0_0_50px_rgba(16,185,129,0.35)]'
                  : animationState === 'thinking'
                    ? 'border-amber-400/60 bg-amber-500/10 shadow-[0_0_45px_rgba(245,158,11,0.3)]'
                    : 'border-violet-400/40 bg-violet-500/10 shadow-[0_0_35px_rgba(124,58,237,0.25)]'
            }`}
          >
            {animationState === 'listening' ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-3 rounded-full border border-emerald-400/40 animate-ping"
              />
            ) : null}
            <div className="flex flex-col items-center gap-2">
              {displayMode === '3d' ? (
                <Sparkles className="h-10 w-10 text-fuchsia-300" />
              ) : (
                <Camera className="h-10 w-10 text-amber-300" />
              )}
              <span className="font-display text-xs font-semibold tracking-widest uppercase text-zinc-200">
                {displayMode === '3d' ? '3D Canvas Slot' : 'Real Photo Slot'}
              </span>
              {animationState === 'speaking' ? (
                <div className="flex items-end gap-1 h-4" aria-label="Voice speaking visualizer">
                  <span className="w-1 h-2 rounded-full bg-fuchsia-400 animate-pulse" />
                  <span className="w-1 h-4 rounded-full bg-amber-300 animate-pulse [animation-delay:120ms]" />
                  <span className="w-1 h-3 rounded-full bg-violet-300 animate-pulse [animation-delay:240ms]" />
                  <span className="w-1 h-4 rounded-full bg-fuchsia-400 animate-pulse [animation-delay:360ms]" />
                  <span className="w-1 h-2 rounded-full bg-amber-300 animate-pulse [animation-delay:480ms]" />
                </div>
              ) : null}
            </div>
          </div>

          <div className="mt-5">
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

          <p className="mt-3 max-w-xs text-xs text-zinc-400 leading-relaxed">
            {displayMode === '3d'
              ? 'Reserved for Three.js / React Three Fiber human .glb avatar (Phase 5).'
              : 'Reserved for Dhinesh Jayavel uploaded portrait & speaking pulse (Phase 5).'}
          </p>
        </div>

        {/* Bottom corner spec badge */}
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] text-zinc-500">
          <span>
            Asset: {assetConfig?.model3dUrl || assetConfig?.realPhotoUrl ? 'Linked' : 'Unassigned'}
          </span>
          <span className="font-mono">lipSync: {assetConfig?.lipSyncSupported ? 'on' : 'phase-6'}</span>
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
                  ? 'Speaking Active'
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
