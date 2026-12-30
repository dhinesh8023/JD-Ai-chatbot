import { BrainCircuit, Mic, ShieldCheck, Trash2, Volume2 } from 'lucide-react';
import {
  BUILTIN_LANGUAGES,
  SPEECH_LOCALES,
  type LanguageOption,
  type PersonalityMode,
  type SpeechLocaleOption,
  type SupportedLanguage,
  type VisitorMemoryProfile,
  type VoiceConfigResponse,
  type VoiceSettings,
} from '@jd-ai/shared';
import { Badge, Button, Card } from '@jd-ai/ui';

export interface PreferencesPageProps {
  sessionId: string;
  memory: VisitorMemoryProfile | null;
  supportedLanguages?: LanguageOption[];
  voiceSettings?: VoiceSettings;
  voiceConfig?: VoiceConfigResponse | null;
  availableVoices?: SpeechSynthesisVoice[];
  speechLocales?: SpeechLocaleOption[];
  onUpdateVoiceSettings?: (patch: Partial<VoiceSettings>) => void;
  onUpdateMemory: (
    patch: Partial<
      Pick<
        VisitorMemoryProfile,
        'allowLongTermMemory' | 'preferredMode' | 'preferredLanguage'
      >
    >
  ) => Promise<VisitorMemoryProfile>;
  onClearMemory: () => Promise<VisitorMemoryProfile>;
}

export function PreferencesPage({
  sessionId,
  memory,
  supportedLanguages = BUILTIN_LANGUAGES,
  voiceSettings,
  voiceConfig,
  availableVoices = [],
  speechLocales = SPEECH_LOCALES,
  onUpdateVoiceSettings,
  onUpdateMemory,
  onClearMemory,
}: PreferencesPageProps) {
  const allowLongTerm = memory?.allowLongTermMemory ?? false;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="purple">Personalization</Badge>
          <Badge tone="magenta">Voice Controls</Badge>
          <Badge tone="emerald">Memory Isolation</Badge>
        </div>
        <h2 className="mt-2 font-display text-xl sm:text-2xl font-bold text-white">
          Voice, Conversation Memory &amp; Preferences
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-zinc-400">
          Configure hands-free Speech-to-Text, Text-to-Speech voices, and visitor session privacy. Visitor memory remains strictly isolated from Dhinesh Jayavel&apos;s verified knowledge base.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-fuchsia-400 shrink-0" />
            <h3 className="font-display text-base font-semibold text-white">
              Opt-in Session Memory
            </h3>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 sm:px-4 py-3 text-sm text-zinc-200 cursor-pointer min-h-[52px]">
            <div className="min-w-0">
              <p className="font-medium text-white">Enable Long-Term Session Memory</p>
              <p className="text-xs text-zinc-400">
                Remembers your preferred mode, language, and explored topics across chats.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Enable Long-Term Session Memory"
              checked={allowLongTerm}
              onChange={(e) =>
                void onUpdateMemory({ allowLongTermMemory: e.target.checked })
              }
              className="h-5 w-5 shrink-0 accent-fuchsia-500"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="pref-default-mode"
                className="block text-xs text-zinc-300 mb-1.5"
              >
                Default Personality Mode
              </label>
              <select
                id="pref-default-mode"
                value={memory?.preferredMode ?? 'auto'}
                onChange={(e) =>
                  void onUpdateMemory({
                    preferredMode: e.target.value as PersonalityMode,
                  })
                }
                className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
              >
                <option value="auto">Automatic</option>
                <option value="personal">Personal (Casual)</option>
                <option value="professional">Professional (Recruiter)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="pref-default-lang"
                className="block text-xs text-zinc-300 mb-1.5"
              >
                Preferred Language
              </label>
              <select
                id="pref-default-lang"
                value={memory?.preferredLanguage ?? 'auto'}
                onChange={(e) =>
                  void onUpdateMemory({
                    preferredLanguage: e.target.value as SupportedLanguage,
                  })
                }
                className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
              >
                {supportedLanguages.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.nativeLabel && lang.nativeLabel !== lang.label
                      ? `${lang.label} (${lang.nativeLabel})`
                      : lang.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" />
              <h3 className="font-display text-base font-semibold text-white">
                Remembered Topics &amp; Privacy Control
              </h3>
            </div>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => void onClearMemory()}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Memory
            </Button>
          </div>

          <p className="font-mono text-[11px] text-zinc-500 break-all">
            Visitor Session ID: {sessionId}
          </p>

          <div>
            <p className="text-xs text-zinc-400 mb-2">Remembered Session Topics</p>
            {memory && memory.rememberedTopics.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {memory.rememberedTopics.map((topic) => (
                  <Badge key={topic} tone="gold">
                    {topic}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-500">
                No long-term topics stored for this session yet.
              </p>
            )}
          </div>
        </Card>

        {voiceSettings && onUpdateVoiceSettings ? (
          <Card className="p-5 space-y-4 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Volume2 className="h-5 w-5 text-fuchsia-400" />
                <h3 className="font-display text-base font-semibold text-white">
                  Voice Interaction &amp; Provider Configuration
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <Badge tone="purple">
                  STT: {voiceConfig?.stt.provider ?? 'web-speech'}
                </Badge>
                <Badge tone="gold">
                  TTS: {voiceConfig?.tts.provider ?? 'web-speech'}
                </Badge>
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-zinc-200 cursor-pointer">
              <div>
                <p className="font-medium text-white">Auto-Speak AI Responses</p>
                <p className="text-xs text-zinc-400">
                  Automatically read JD-AI answers aloud using your matched Tamil or English voice.
                </p>
              </div>
              <input
                type="checkbox"
                checked={voiceSettings.autoSpeakResponses && !voiceSettings.muted}
                onChange={(e) =>
                  onUpdateVoiceSettings({
                    autoSpeakResponses: e.target.checked,
                    muted: !e.target.checked,
                  })
                }
                className="h-4 w-4 accent-fuchsia-500"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  <span className="inline-flex items-center gap-1">
                    <Mic className="h-3.5 w-3.5 text-fuchsia-400" />
                    Speech Recognition Language
                  </span>
                </label>
                <select
                  value={voiceSettings.speechLocale}
                  onChange={(e) =>
                    onUpdateVoiceSettings({ speechLocale: e.target.value })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
                >
                  {speechLocales.map((loc) => (
                    <option key={loc.code} value={loc.code}>
                      {loc.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Voice Playback Speed
                </label>
                <select
                  value={voiceSettings.ttsSpeed}
                  onChange={(e) =>
                    onUpdateVoiceSettings({ ttsSpeed: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
                >
                  <option value={0.75}>0.75x (Slow / Clear)</option>
                  <option value={1}>1.0x (Normal)</option>
                  <option value={1.25}>1.25x (Brisk)</option>
                  <option value={1.5}>1.5x (Fast)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  TTS Voice Profile
                </label>
                <select
                  value={voiceSettings.selectedVoiceURI}
                  onChange={(e) =>
                    onUpdateVoiceSettings({ selectedVoiceURI: e.target.value })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
                >
                  <option value="">Automatic (Match Reply Language)</option>
                  {availableVoices.map((voice) => (
                    <option key={voice.voiceURI} value={voice.voiceURI}>
                      {voice.name} ({voice.lang})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {voiceConfig?.limitations && voiceConfig.limitations.length > 0 ? (
              <div className="rounded-xl border border-white/10 bg-black/30 p-3.5 text-xs text-zinc-400 space-y-1">
                <p className="font-medium text-zinc-300">
                  Voice Provider Notes &amp; Limitations
                </p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {voiceConfig.limitations.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Card>
        ) : null}
      </div>
    </div>
  );
}
