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
    <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
      {/* Left: Voice input locale + Auto-speak toggle */}
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-[11px] text-zinc-300">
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
          title="Automatically read AI replies aloud"
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
            settings.autoSpeakResponses
              ? 'border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-200'
              : 'border-white/10 bg-black/30 text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {settings.autoSpeakResponses ? (
            <Volume2 className="h-3.5 w-3.5 text-fuchsia-300" />
          ) : (
            <VolumeX className="h-3.5 w-3.5" />
          )}
          <span>Auto-Speak {settings.autoSpeakResponses ? 'On' : 'Off'}</span>
        </button>

        <label className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-[11px] text-zinc-300">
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
            className="hidden sm:block max-w-[160px] truncate rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-[11px] text-zinc-300 focus:outline-none cursor-pointer"
          >
            <option value="" className="bg-[#111119]">
              Auto Voice (By Language)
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
      <div className="flex items-center gap-1.5">
        {isSpeakingOrPaused ? (
          <>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-fuchsia-300 mr-1">
              <span
                className={`h-2 w-2 rounded-full ${
                  playbackStatus === 'playing'
                    ? 'bg-fuchsia-400 animate-ping'
                    : playbackStatus === 'loading'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-zinc-400'
                }`}
              />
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
                className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-200 hover:bg-white/10 transition"
              >
                <Pause className="h-3.5 w-3.5" />
              </button>
            ) : playbackStatus === 'paused' ? (
              <button
                type="button"
                onClick={onResume}
                aria-label="Resume speech"
                title="Resume"
                className="rounded-lg border border-fuchsia-400/40 bg-fuchsia-500/20 p-1.5 text-fuchsia-200 hover:bg-fuchsia-500/30 transition"
              >
                <Play className="h-3.5 w-3.5" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={onStop}
              aria-label="Stop speech"
              title="Stop"
              className="rounded-lg border border-rose-500/40 bg-rose-500/15 p-1.5 text-rose-200 hover:bg-rose-500/25 transition"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
          </>
        ) : onReplayLast ? (
          <button
            type="button"
            onClick={onReplayLast}
            title="Play latest AI reply"
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/10 hover:text-white transition"
          >
            <Volume2 className="h-3.5 w-3.5 text-amber-300" />
            <span>Speak Last Reply</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
