import { BrainCircuit, ShieldCheck, Trash2 } from 'lucide-react';
import {
  BUILTIN_LANGUAGES,
  type LanguageOption,
  type PersonalityMode,
  type SupportedLanguage,
  type VisitorMemoryProfile,
} from '@jd-ai/shared';
import { Badge, Button, Card } from '@jd-ai/ui';

export interface PreferencesPageProps {
  sessionId: string;
  memory: VisitorMemoryProfile | null;
  supportedLanguages?: LanguageOption[];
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
  onUpdateMemory,
  onClearMemory,
}: PreferencesPageProps) {
  const allowLongTerm = memory?.allowLongTermMemory ?? false;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <Badge tone="purple">Phase 4</Badge>
          <Badge tone="emerald">Memory Isolation</Badge>
        </div>
        <h2 className="mt-2 font-display text-2xl font-bold text-white">
          Conversation Memory &amp; Preferences
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Manage your visitor session preferences and opt-in memory. Visitor conversation memory is strictly isolated from Dhinesh Jayavel&apos;s verified knowledge base.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-fuchsia-400" />
            <h3 className="font-display text-base font-semibold text-white">
              Opt-in Session Memory
            </h3>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-zinc-200 cursor-pointer">
            <div>
              <p className="font-medium text-white">Enable Long-Term Session Memory</p>
              <p className="text-xs text-zinc-400">
                Remembers your preferred mode, language, and explored topics across chats.
              </p>
            </div>
            <input
              type="checkbox"
              checked={allowLongTerm}
              onChange={(e) =>
                void onUpdateMemory({ allowLongTermMemory: e.target.checked })
              }
              className="h-4 w-4 accent-fuchsia-500"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Default Personality Mode
              </label>
              <select
                value={memory?.preferredMode ?? 'auto'}
                onChange={(e) =>
                  void onUpdateMemory({
                    preferredMode: e.target.value as PersonalityMode,
                  })
                }
                className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
              >
                <option value="auto">Automatic</option>
                <option value="personal">Personal (Casual)</option>
                <option value="professional">Professional (Recruiter)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Preferred Language
              </label>
              <select
                value={memory?.preferredLanguage ?? 'auto'}
                onChange={(e) =>
                  void onUpdateMemory({
                    preferredLanguage: e.target.value as SupportedLanguage,
                  })
                }
                className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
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

        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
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
      </div>
    </div>
  );
}
