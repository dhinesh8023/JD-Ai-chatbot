import { useEffect, useState } from 'react';
import { BarChart3, RefreshCw, ThumbsUp, Users } from 'lucide-react';
import { KNOWLEDGE_CATEGORIES, type AdminAnalyticsData } from '@jd-ai/shared';
import { Badge, Button, Card, ErrorBanner, LoadingSpinner } from '@jd-ai/ui';
import { adminApi, AdminApiError } from '../services/adminApi';

const CATEGORY_LABELS = new Map<string, string>(
  KNOWLEDGE_CATEGORIES.map((c) => [c.id, c.label])
);

export function AnalyticsSection() {
  const [data, setData] = useState<AdminAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getAnalytics();
      setData(res);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading && !data) {
    return (
      <div className="py-16 flex justify-center">
        <LoadingSpinner label="Aggregating visitor analytics..." />
      </div>
    );
  }

  const maxLang = Math.max(1, ...(data?.languageBreakdown.map((x) => x.count) ?? [1]));
  const maxIntent = Math.max(1, ...(data?.intentBreakdown.map((x) => x.count) ?? [1]));

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge tone="gold">Analytics</Badge>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
            Visitor &amp; Knowledge Analytics
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-zinc-400">
            Language distribution, intent mix, personality modes, feedback ratio, and category verification coverage.
          </p>
        </div>
        <Button type="button" variant="secondary" size="sm" onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      {error ? <ErrorBanner title="Analytics" message={error} /> : null}

      {data ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Visitor Sessions</span>
                <Users className="h-4 w-4 text-fuchsia-400" />
              </div>
              <p className="font-display text-2xl font-bold text-white">{data.totalSessions}</p>
              <p className="text-[11px] text-zinc-400">
                {data.longTermMemoryOptInCount} opted into session memory
              </p>
            </Card>

            <Card className="p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Response Feedback</span>
                <ThumbsUp className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="font-display text-2xl font-bold text-white">
                👍 {data.feedbackSummary.up} / 👎 {data.feedbackSummary.down}
              </p>
              <p className="text-[11px] text-zinc-400">
                {data.feedbackSummary.unrated} unrated AI replies
              </p>
            </Card>

            <Card className="p-4 space-y-1">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Personality Mode Mix</span>
                <BarChart3 className="h-4 w-4 text-amber-400" />
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {data.modeBreakdown.length === 0 ? (
                  <span className="text-xs text-zinc-400">No messages recorded</span>
                ) : (
                  data.modeBreakdown.map((m) => (
                    <Badge key={m.mode} tone="purple">
                      {m.mode}: {m.count}
                    </Badge>
                  ))
                )}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-4 sm:p-5 space-y-3">
              <h3 className="font-display text-base font-semibold text-white">
                Language Usage
              </h3>
              {data.languageBreakdown.length === 0 ? (
                <p className="text-xs text-zinc-400">No language activity recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {data.languageBreakdown.map((row) => (
                    <div key={row.language} className="space-y-1 text-xs">
                      <div className="flex justify-between text-zinc-300">
                        <span className="font-mono uppercase">{row.language}</span>
                        <span>{row.count}</span>
                      </div>
                      <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500"
                          style={{ width: `${Math.round((row.count / maxLang) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-4 sm:p-5 space-y-3">
              <h3 className="font-display text-base font-semibold text-white">
                Top Visitor Intents
              </h3>
              {data.intentBreakdown.length === 0 ? (
                <p className="text-xs text-zinc-400">No intent telemetry recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {data.intentBreakdown.slice(0, 7).map((row) => (
                    <div key={row.intent} className="space-y-1 text-xs">
                      <div className="flex justify-between text-zinc-300">
                        <span className="font-mono">{row.intent}</span>
                        <span>{row.count}</span>
                      </div>
                      <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-500 to-fuchsia-500"
                          style={{ width: `${Math.round((row.count / maxIntent) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <Card className="p-4 sm:p-5 space-y-3">
            <h3 className="font-display text-base font-semibold text-white">
              Knowledge Base Verification Coverage (13 Categories)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {data.knowledgeCategoryBreakdown.map((cat) => (
                <div
                  key={cat.category}
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="text-zinc-200 truncate">
                    {CATEGORY_LABELS.get(cat.category) ?? cat.category}
                  </span>
                  <span className="font-mono text-zinc-400 shrink-0">
                    {cat.verified}/{cat.items} verified
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}
