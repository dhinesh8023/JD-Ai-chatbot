import {
  Gauge,
  Mic,
  Pause,
  Play,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  PlaybackStatus,
  SpeechLocaleOption,
  VoiceConfigResponse,
  VoiceSettings,
} from '@jd-ai/shared';

export interface VoicePlayerBarProps {
  playbackStatus: PlaybackStatus;
  activeSpokenText: string;
  settings: VoiceSettings;
  speechLocales: SpeechLocaleOption[];
  availableVoices: SpeechSynthesisVoice[];
  voiceConfig: VoiceConfigResponse | null;
  onUpdateSettings: (patch: Partial<VoiceSettings>) => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onReplayLast?: () => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5];

export function VoicePlayerBar({
  playbackStatus,
  activeSpokenText,
  settings,
  speechLocales,
  availableVoices,
  voiceConfig,
  onUpdateSettings,
  onPause,
  onResume,
  onStop,
  onReplayLast,
}: VoicePlayerBarProps) {
  const isSpeakingOrPaused =
    playbackStatus === 'playing' ||
    playbackStatus === 'paused' ||
    playbackStatus === 'loading';

  return (
    <div
      className="rounded-xl border border-white/[0.09] bg-black/35 backdrop-blur-md px-2.5 sm:px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
      role="region"
      aria-label="Voice playback and speech controls"
    >
      {/* Left: Voice input locale + Auto-speak toggle */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
        <label className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] text-zinc-200">
          <Mic className="h-3.5 w-3.5 text-fuchsia-400 shrink-0" />
          <span className="sr-only">Voice input language</span>
          <select
            aria-label="Voice input language"
            value={settings.speechLocale}
            onChange={(e) => onUpdateSettings({ speechLocale: e.target.value })}
            className="bg-transparent text-[11px] text-zinc-100 focus:outline-none cursor-pointer"
          >
            {speechLocales.map((loc) => (
              <option key={loc.code} value={loc.code} className="bg-[#111119]">
                {loc.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() =>
            onUpdateSettings({ autoSpeakResponses: !settings.autoSpeakResponses })
          }
          aria-pressed={settings.autoSpeakResponses}
          title="Automatically read AI replies aloud"
          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
            settings.autoSpeakResponses
              ? 'border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-100'
              : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:text-white'
          }`}
        >
          {settings.autoSpeakResponses ? (
            <Volume2 className="h-3.5 w-3.5 text-fuchsia-300" />
          ) : (
            <VolumeX className="h-3.5 w-3.5" />
          )}
          <span>Auto-Speak {settings.autoSpeakResponses ? 'On' : 'Off'}</span>
        </button>

        <label className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] text-zinc-200">
          <Gauge className="h-3 w-3 text-amber-400 shrink-0" />
          <span className="sr-only">Voice speed</span>
          <select
            aria-label="Voice speed"
            value={settings.ttsSpeed}
            onChange={(e) => onUpdateSettings({ ttsSpeed: Number(e.target.value) })}
            className="bg-transparent text-[11px] text-zinc-100 focus:outline-none cursor-pointer"
          >
            {SPEED_OPTIONS.map((spd) => (
              <option key={spd} value={spd} className="bg-[#111119]">
                {spd}x
              </option>
            ))}
          </select>
        </label>

        {availableVoices.length > 0 && voiceConfig?.tts.provider === 'web-speech' ? (
          <select
            aria-label="Voice selection"
            value={settings.selectedVoiceURI}
            onChange={(e) => onUpdateSettings({ selectedVoiceURI: e.target.value })}
            className="hidden sm:block min-h-[34px] max-w-[185px] truncate rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] text-zinc-200 focus:outline-none cursor-pointer"
          >
            <option value="" className="bg-[#111119]">
              Auto Voice (Lang)
            </option>
            {availableVoices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI} className="bg-[#111119]">
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {/* Right: Playback status & controls */}
      <div className="flex items-center gap-1.5" aria-live="polite">
        {isSpeakingOrPaused ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-fuchsia-200 mr-1">
              {playbackStatus === 'playing' ? (
                <span
                  aria-hidden="true"
                  className="inline-flex items-end gap-0.5 h-3.5"
                >
                  <span className="w-0.5 h-1.5 rounded-full bg-fuchsia-400 animate-pulse" />
                  <span className="w-0.5 h-3 rounded-full bg-amber-300 animate-pulse [animation-delay:110ms]" />
                  <span className="w-0.5 h-2 rounded-full bg-violet-300 animate-pulse [animation-delay:220ms]" />
                  <span className="w-0.5 h-3.5 rounded-full bg-fuchsia-400 animate-pulse [animation-delay:330ms]" />
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full motion-reduce:animate-none ${
                    playbackStatus === 'loading' ? 'bg-amber-400 animate-pulse' : 'bg-zinc-400'
                  }`}
                />
              )}
              <span className="hidden sm:inline max-w-[140px] truncate">
                {playbackStatus === 'loading'
                  ? 'Synthesizing audio...'
                  : playbackStatus === 'paused'
                    ? 'Paused'
                    : activeSpokenText || 'Speaking...'}
              </span>
            </span>

            {playbackStatus === 'playing' ? (
              <button
                type="button"
                onClick={onPause}
                aria-label="Pause speech"
                title="Pause"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-100 hover:bg-white/10 transition"
              >
                <Pause className="h-3.5 w-3.5" />
              </button>
            ) : playbackStatus === 'paused' ? (
              <button
                type="button"
                onClick={onResume}
                aria-label="Resume speech"
                title="Resume"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-fuchsia-400/40 bg-fuchsia-500/20 p-1.5 text-fuchsia-100 hover:bg-fuchsia-500/30 transition"
              >
                <Play className="h-3.5 w-3.5" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={onStop}
              aria-label="Stop speech"
              title="Stop"
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/15 p-1.5 text-rose-200 hover:bg-rose-500/25 transition"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
          </>
        ) : onReplayLast ? (
          <button
            type="button"
            onClick={onReplayLast}
            title="Play latest AI reply"
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-white/10 hover:text-white transition"
          >
            <Volume2 className="h-3.5 w-3.5 text-amber-300" />
            <span>Speak Last Reply</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
