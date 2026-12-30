import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Check, KeyRound, Save, Trash2 } from 'lucide-react';
import {
  PERSONALITY_MODES,
  SPEECH_LOCALES,
  type AdminSystemConfig,
  type PersonalityMode,
  type VoiceSttProvider,
  type VoiceTtsProvider,
} from '@jd-ai/shared';
import { Badge, Button, Card, ErrorBanner, LoadingSpinner } from '@jd-ai/ui';
import { adminApi, AdminApiError } from '../services/adminApi';

export type ConfigPanelKind =
  | 'ai_personality'
  | 'ai_model'
  | 'avatar_settings'
  | 'voice_settings'
  | 'language_settings';

export interface ConfigSectionProps {
  kind: ConfigPanelKind;
}

export function ConfigSection({ kind }: ConfigSectionProps) {
  const [config, setConfig] = useState<AdminSystemConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    adminApi
      .getConfig()
      .then((c) => setConfig(c))
      .catch((err) =>
        setError(err instanceof AdminApiError ? err.message : 'Failed to load config.')
      )
      .finally(() => setLoading(false));
  }, [kind]);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!config) return;
    setSaving(true);
    setError(null);
    setSavedNotice(false);
    try {
      const updated = await adminApi.updateConfig({
        ai: {
          provider: config.ai.provider,
          model: config.ai.model,
          systemPromptOverride: config.ai.systemPromptOverride,
          temperature: config.ai.temperature,
          maxTokens: config.ai.maxTokens,
          timeoutMs: config.ai.timeoutMs,
          maxRetries: config.ai.maxRetries,
        },
        rag: config.rag,
        personality: config.personality,
        language: config.language,
        voice: {
          sttProvider: config.voice.sttProvider,
          sttModel: config.voice.sttModel,
          ttsProvider: config.voice.ttsProvider,
          ttsModel: config.voice.ttsModel,
          ttsVoiceId: config.voice.ttsVoiceId,
          defaultSpeechLocale: config.voice.defaultSpeechLocale,
          autoSpeakDefault: config.voice.autoSpeakDefault,
        },
        website: config.website,
        avatar: config.avatar,
      });
      setConfig(updated);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    setError(null);
    try {
      const res = await adminApi.uploadAvatarPhoto(file);
      setConfig(res.config);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleClearPhoto = async () => {
    setUploadingPhoto(true);
    setError(null);
    try {
      const res = await adminApi.clearAvatarPhoto();
      setConfig(res.config);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Unable to clear photo.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  if (loading || !config) {
    return (
      <div className="py-16 flex justify-center">
        <LoadingSpinner label="Loading system configuration..." />
      </div>
    );
  }

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge tone="purple">Live Runtime Configuration</Badge>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
            {kind === 'ai_personality'
              ? 'AI Personality & System Prompt'
              : kind === 'ai_model'
                ? 'AI Provider, Model & RAG Settings'
                : kind === 'avatar_settings'
                  ? '3D Human Avatar & Owner Portrait'
                  : kind === 'voice_settings'
                    ? 'Voice Interaction Settings'
                    : 'Multilingual & Language Settings'}
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-zinc-400">
            Changes apply immediately to backend inference, RAG retrieval, and voice pipelines without exposing server-side API keys.
          </p>
        </div>
        {savedNotice ? (
          <Badge tone="emerald">
            <Check className="h-3 w-3 mr-1 inline" />
            Saved &amp; Active
          </Badge>
        ) : null}
      </div>

      {error ? <ErrorBanner title="Configuration" message={error} /> : null}

      <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
        {kind === 'ai_personality' ? (
          <Card className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Default Personality Mode
                </label>
                <select
                  value={config.personality.defaultMode}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      personality: {
                        ...config.personality,
                        defaultMode: e.target.value as PersonalityMode,
                      },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
                >
                  {PERSONALITY_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} — {m.description}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Public Welcome Headline
                </label>
                <input
                  type="text"
                  value={config.website.welcomeTitle}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      website: { ...config.website, welcomeTitle: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Custom Persona Notes (Appended beside anti-hallucination safety rules)
              </label>
              <textarea
                rows={3}
                value={config.personality.customPersonaNotes}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    personality: {
                      ...config.personality,
                      customPersonaNotes: e.target.value,
                    },
                  })
                }
                placeholder="e.g., Highlight hands-on full-stack architecture and hackathon leadership concisely."
                className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                System Prompt Directive Override
              </label>
              <textarea
                rows={4}
                value={config.ai.systemPromptOverride}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    ai: { ...config.ai, systemPromptOverride: e.target.value },
                  })
                }
                placeholder="Optional admin-level instructions layered cleanly under non-overridable grounding rules."
                className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
              />
            </div>
          </Card>
        ) : null}

        {kind === 'ai_model' ? (
          <>
            <Card className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-zinc-300">
                <KeyRound className="h-4 w-4 text-amber-400" />
                <span>Server-Side API Secrets (never returned to browser)</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge tone={config.ai.geminiKeyConfigured ? 'emerald' : 'gold'}>
                  GEMINI_API_KEY: {config.ai.geminiKeyConfigured ? 'Configured' : 'Not Set'}
                </Badge>
                <Badge tone={config.ai.openaiKeyConfigured ? 'emerald' : 'gold'}>
                  OPENAI_API_KEY: {config.ai.openaiKeyConfigured ? 'Configured' : 'Not Set'}
                </Badge>
              </div>
            </Card>

            <Card className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">AI Provider</label>
                <select
                  value={config.ai.provider}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      ai: { ...config.ai, provider: e.target.value as 'gemini' | 'openai' },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
                >
                  <option value="gemini">Google Gemini</option>
                  <option value="openai">OpenAI</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Model Name</label>
                <input
                  type="text"
                  value={config.ai.model}
                  onChange={(e) =>
                    setConfig({ ...config, ai: { ...config.ai, model: e.target.value } })
                  }
                  placeholder="gemini-2.5-flash or gpt-4o-mini"
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Temperature ({config.ai.temperature})
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0"
                  max="2"
                  value={config.ai.temperature}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      ai: { ...config.ai, temperature: Number(e.target.value) },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Max Output Tokens
                </label>
                <input
                  type="number"
                  min="64"
                  max="8192"
                  value={config.ai.maxTokens}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      ai: { ...config.ai, maxTokens: Number(e.target.value) },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  RAG Similarity Threshold
                </label>
                <input
                  type="number"
                  step="0.02"
                  min="-1"
                  max="1"
                  value={config.rag.similarityThreshold}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      rag: {
                        ...config.rag,
                        similarityThreshold: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">RAG Top-K Chunks</label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={config.rag.topK}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      rag: { ...config.rag, topK: Number(e.target.value) },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>
            </Card>
          </>
        ) : null}

        {kind === 'voice_settings' ? (
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge tone={config.voice.sttKeyConfigured ? 'emerald' : 'gold'}>
                Cloud STT Key: {config.voice.sttKeyConfigured ? 'Configured' : 'Browser Mode ($0)'}
              </Badge>
              <Badge tone={config.voice.ttsKeyConfigured ? 'emerald' : 'gold'}>
                Cloud TTS Key: {config.voice.ttsKeyConfigured ? 'Configured' : 'Browser Mode ($0)'}
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">STT Provider</label>
                <select
                  value={config.voice.sttProvider}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      voice: {
                        ...config.voice,
                        sttProvider: e.target.value as VoiceSttProvider,
                      },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
                >
                  <option value="web-speech">Browser Web Speech (Free)</option>
                  <option value="openai">OpenAI Whisper</option>
                  <option value="groq">Groq Whisper</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">STT Model</label>
                <input
                  type="text"
                  value={config.voice.sttModel}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      voice: { ...config.voice, sttModel: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Default Speech Locale
                </label>
                <select
                  value={config.voice.defaultSpeechLocale}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      voice: { ...config.voice, defaultSpeechLocale: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
                >
                  {SPEECH_LOCALES.map((loc) => (
                    <option key={loc.code} value={loc.code}>
                      {loc.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">TTS Provider</label>
                <select
                  value={config.voice.ttsProvider}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      voice: {
                        ...config.voice,
                        ttsProvider: e.target.value as VoiceTtsProvider,
                      },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
                >
                  <option value="web-speech">Browser SpeechSynthesis (Free)</option>
                  <option value="openai">OpenAI TTS</option>
                  <option value="elevenlabs">ElevenLabs</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">TTS Model</label>
                <input
                  type="text"
                  value={config.voice.ttsModel}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      voice: { ...config.voice, ttsModel: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">TTS Voice ID</label>
                <input
                  type="text"
                  value={config.voice.ttsVoiceId}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      voice: { ...config.voice, ttsVoiceId: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
          </Card>
        ) : null}

        {kind === 'language_settings' ? (
          <Card className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Default Language</label>
                <select
                  value={config.language.defaultLanguage}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      language: { ...config.language, defaultLanguage: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
                >
                  <option value="auto">Auto Detect</option>
                  <option value="en">English</option>
                  <option value="ta">Tamil (தமிழ்)</option>
                  <option value="thanglish">Thanglish</option>
                  <option value="hi">Hindi (हिन्दी)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Extra Configurable Languages (code:Label)
                </label>
                <input
                  type="text"
                  value={config.language.extraLanguages}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      language: { ...config.language, extraLanguages: e.target.value },
                    })
                  }
                  placeholder="te:Telugu,ml:Malayalam,kn:Kannada"
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-6 text-xs text-zinc-200">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.language.autoDetect}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      language: { ...config.language, autoDetect: e.target.checked },
                    })
                  }
                  className="accent-fuchsia-500"
                />
                Automatic Language Detection
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.language.preserveFollowUpLanguage}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      language: {
                        ...config.language,
                        preserveFollowUpLanguage: e.target.checked,
                      },
                    })
                  }
                  className="accent-fuchsia-500"
                />
                Preserve Visitor Language on Follow-ups
              </label>
            </div>
          </Card>
        ) : null}

        {kind === 'avatar_settings' && config.avatar ? (
          <Card className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Default Display Mode
                </label>
                <select
                  value={config.avatar.defaultMode}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      avatar: {
                        ...config.avatar!,
                        defaultMode: e.target.value as '3d' | 'photo',
                      },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
                >
                  <option value="3d">3D Digital Human (.glb)</option>
                  <option value="photo">Real Portrait Photograph</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Avatar Title / Label
                </label>
                <input
                  type="text"
                  value={config.avatar.avatarName}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      avatar: { ...config.avatar!, avatarName: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Desktop 3D Model (.glb URL or path)
                </label>
                <input
                  type="text"
                  value={config.avatar.model3dUrl}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      avatar: { ...config.avatar!, model3dUrl: e.target.value },
                    })
                  }
                  placeholder="/assets/avatars/Business_Male_06.low.glb"
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Mobile / Lightweight 3D Model (.glb URL or path)
                </label>
                <input
                  type="text"
                  value={config.avatar.model3dMobileUrl}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      avatar: { ...config.avatar!, model3dMobileUrl: e.target.value },
                    })
                  }
                  placeholder="/assets/avatars/Business_Male_06.low.glb"
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Animation Clips Asset (.glb URL or empty for embedded clips)
                </label>
                <input
                  type="text"
                  value={config.avatar.animationsUrl}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      avatar: { ...config.avatar!, animationsUrl: e.target.value },
                    })
                  }
                  placeholder="/assets/avatars/rocketbox-anims-male.glb"
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Real Portrait Photo URL (or upload below)
                </label>
                <input
                  type="text"
                  value={config.avatar.realPhotoUrl}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      avatar: { ...config.avatar!, realPhotoUrl: e.target.value },
                    })
                  }
                  placeholder="/api/avatar/photo/... or https://..."
                  className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <div>
                <p className="text-xs font-medium text-white">
                  Upload Real Owner Portrait (JPG / PNG / WEBP, max 5MB)
                </p>
                <p className="text-[11px] text-zinc-400">
                  Displayed when visitors toggle Real Photo mode on the public JD-AI stage.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3 py-2 text-xs font-medium text-white hover:opacity-95">
                  <Camera className="h-3.5 w-3.5" />
                  <span>{uploadingPhoto ? 'Uploading...' : 'Upload Portrait'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingPhoto}
                    onChange={(e) => void handlePhotoUpload(e)}
                    className="hidden"
                  />
                </label>
                {config.avatar.realPhotoUrl ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={uploadingPhoto}
                    onClick={() => void handleClearPhoto()}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear Photo</span>
                  </Button>
                ) : null}
              </div>
            </div>
          </Card>
        ) : null}

        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            <Save className="h-4 w-4" />
            <span>{saving ? 'Applying Settings...' : 'Save Configuration'}</span>
          </Button>
        </div>
      </form>
    </div>
  );
}
