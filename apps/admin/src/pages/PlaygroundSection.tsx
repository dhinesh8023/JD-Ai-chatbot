import { useState, type FormEvent } from 'react';
import { FlaskConical, Play, ShieldAlert } from 'lucide-react';
import {
  BUILTIN_LANGUAGES,
  PERSONALITY_MODES,
  type AdminPlaygroundResponse,
  type PersonalityMode,
  type SupportedLanguage,
} from '@jd-ai/shared';
import { Badge, Button, Card, ErrorBanner } from '@jd-ai/ui';
import { adminApi, AdminApiError } from '../services/adminApi';

const PLAYGROUND_PRESETS = [
  { label: 'English (Projects)', q: 'Tell me about Campus Lost and Found 2.0.' },
  { label: 'Tamil (தினேஷ்)', q: 'தினேஷ் ஜெயவேல் என்ன திட்டங்கள் செய்துள்ளார்?' },
  { label: 'Thanglish', q: 'Dhinesh enna technologies use pannirukaaru?' },
  { label: 'CGPA Conflict Check', q: 'What is Dhinesh CGPA?' },
  { label: 'Unknown Guardrail', q: 'What is Dhinesh favorite spacecraft model?' },
];

export function PlaygroundSection() {
  const [question, setQuestion] = useState(PLAYGROUND_PRESETS[0]!.q);
  const [mode, setMode] = useState<PersonalityMode>('auto');
  const [language, setLanguage] = useState<SupportedLanguage>('auto');
  const [compareModes, setCompareModes] = useState(true);
  const [includeUnverified, setIncludeUnverified] = useState(false);
  const [customOverride, setCustomOverride] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AdminPlaygroundResponse | null>(null);

  const handleRun = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!question.trim() || running) return;
    setRunning(true);
    setError(null);
    try {
      const res = await adminApi.runPlayground({
        question: question.trim(),
        mode,
        language,
        compareModes,
        includeUnverifiedPreview: includeUnverified,
        customSystemPromptOverride: customOverride.trim() || undefined,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Playground run failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6 min-w-0">
      <div>
        <Badge tone="magenta">Admin Sandbox</Badge>
        <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
          AI Testing &amp; RAG Playground
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-zinc-400">
          Inspect retrieved RAG chunks, test English/Tamil/Thanglish grounding, compare Personal vs. Professional personality modes, and audit hallucination guardrails.
        </p>
      </div>

      {error ? <ErrorBanner title="Playground" message={error} /> : null}

      <Card glow className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {PLAYGROUND_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => setQuestion(preset.q)}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-200 hover:border-fuchsia-400/40 hover:bg-fuchsia-500/10 transition"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void handleRun(e)} className="space-y-3.5">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Test Question</label>
            <textarea
              rows={2}
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask JD-AI a test question in English, Tamil, or Thanglish..."
              className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white focus:border-fuchsia-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Personality Mode</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as PersonalityMode)}
                className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
              >
                {PERSONALITY_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="w-full rounded-xl border border-white/10 bg-[#111119] px-3 py-2 text-sm text-white"
              >
                {BUILTIN_LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 text-xs text-zinc-200">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={compareModes}
                  onChange={(e) => setCompareModes(e.target.checked)}
                  className="accent-fuchsia-500"
                />
                Compare Personal vs Professional
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeUnverified}
                  onChange={(e) => setIncludeUnverified(e.target.checked)}
                  className="accent-fuchsia-500"
                />
                Preview Unverified/Private Chunks
              </label>
            </div>

            <Button type="submit" disabled={running || !question.trim()} className="w-full">
              <Play className="h-4 w-4" />
              <span>{running ? 'Running Diagnostic...' : 'Run Playground Test'}</span>
            </Button>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Optional Ad-Hoc System Prompt Override (for this test run only)
            </label>
            <input
              type="text"
              value={customOverride}
              onChange={(e) => setCustomOverride(e.target.value)}
              placeholder="e.g., Emphasize open-source contributions concisely..."
              className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white"
            />
          </div>
        </form>
      </Card>

      {result ? (
        <div className="space-y-4">
          <Card className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-fuchsia-400" />
                <h3 className="font-display text-base font-semibold text-white">
                  RAG Retrieval &amp; Anti-Hallucination Diagnostics
                </h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="purple">detected: {result.detectedLanguage}</Badge>
                <Badge tone="gold">mode: {result.effectiveMode}</Badge>
                <Badge tone="emerald">
                  grounding: {result.ragDiagnostics.groundingStatus}
                </Badge>
              </div>
            </div>

            <p className="text-xs text-zinc-300">
              Resolved query:{' '}
              <span className="font-mono text-zinc-100">
                {result.ragDiagnostics.resolvedQuery}
              </span>{' '}
              • Retrieved <strong>{result.ragDiagnostics.retrievedCount}</strong> chunk(s) •
              Blocked: {result.ragDiagnostics.blockedSummary.privateBlocked} private /{' '}
              {result.ragDiagnostics.blockedSummary.unverifiedBlocked} unverified /{' '}
              {result.ragDiagnostics.blockedSummary.outdatedBlocked} outdated.
            </p>

            {result.ragDiagnostics.conflictDetected ? (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{result.ragDiagnostics.conflictSummary}</span>
              </div>
            ) : null}

            {result.ragDiagnostics.sources.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {result.ragDiagnostics.sources.map((src) => (
                  <div
                    key={src.id}
                    className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white truncate">
                        [{src.id}] {src.title}
                      </span>
                      <Badge tone="gold">{(src.relevance * 100).toFixed(0)}%</Badge>
                    </div>
                    <p className="text-[11px] text-zinc-400">
                      {src.category} • {src.verificationStatus}
                    </p>
                    <p className="text-zinc-300 line-clamp-3">{src.excerpt}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </Card>

          <Card className="p-4 sm:p-5 space-y-2.5">
            <h3 className="font-display text-base font-semibold text-white">
              Generated Answer ({result.provider ?? 'unconfigured'} / {result.model ?? 'n/a'})
            </h3>
            {result.answer ? (
              <p className="text-sm text-zinc-200 whitespace-pre-wrap leading-relaxed">
                {result.answer}
              </p>
            ) : (
              <ErrorBanner
                title="LLM Output Unavailable"
                message={
                  result.aiError ??
                  'Set GEMINI_API_KEY or OPENAI_API_KEY in backend .env to preview generated LLM text.'
                }
              />
            )}
          </Card>

          {result.modeComparisons && result.modeComparisons.length > 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {result.modeComparisons.map((run) => (
                <Card key={run.mode} className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <Badge tone={run.mode === 'personal' ? 'magenta' : 'gold'}>
                      {run.mode} mode
                    </Badge>
                    <span className="text-[11px] font-mono text-zinc-400">
                      {run.model ?? 'unconfigured'}
                    </span>
                  </div>
                  {run.answer ? (
                    <p className="text-xs sm:text-sm text-zinc-200 whitespace-pre-wrap">
                      {run.answer}
                    </p>
                  ) : (
                    <p className="text-xs text-amber-300">
                      {run.aiError ?? 'API key required for live comparison text.'} System prompt configured for {run.mode} mode below.
                    </p>
                  )}
                  <details className="text-[11px] text-zinc-400">
                    <summary className="cursor-pointer hover:text-zinc-200">
                      Inspect {run.mode} system prompt
                    </summary>
                    <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-black/50 p-2.5 text-[10px] whitespace-pre-wrap text-zinc-300">
                      {run.systemPromptPreview}
                    </pre>
                  </details>
                </Card>
              ))}
            </div>
          ) : null}

          <Card className="p-4 space-y-2">
            <h3 className="font-display text-sm font-semibold text-white">
              Constructed System Prompt Preview
            </h3>
            <pre className="max-h-64 overflow-auto rounded-xl bg-black/55 border border-white/10 p-3 text-[11px] text-zinc-300 whitespace-pre-wrap">
              {result.systemPromptPreview}
            </pre>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
