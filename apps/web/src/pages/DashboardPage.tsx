import { useCallback, useEffect, useState } from 'react';
import { Cpu, Database, RefreshCw, Server, ShieldCheck } from 'lucide-react';
import type {
  ChatStatusResponse,
  DashboardOverview,
  HealthResponse,
} from '@jd-ai/shared';
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingSpinner,
  StatusPill,
} from '@jd-ai/ui';
import { isSupabaseClientConfigured } from '../config/supabase';
import { apiFetch } from '../services/apiClient';

export function DashboardPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [chatStatus, setChatStatus] = useState<ChatStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTelemetry = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, o, c] = await Promise.all([
        apiFetch<HealthResponse>('/api/health'),
        apiFetch<DashboardOverview>('/api/dashboard/overview'),
        apiFetch<ChatStatusResponse>('/api/chat/status'),
      ]);
      setHealth(h);
      setOverview(o);
      setChatStatus(c);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load backend health telemetry.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTelemetry();
  }, [loadTelemetry]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            System &amp; Module Dashboard
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Live backend telemetry, database readiness, and modular architecture status.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void loadTelemetry()}
          disabled={loading}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Status
        </Button>
      </div>

      {error ? (
        <ErrorBanner
          title="Telemetry Error"
          message={error}
          action={
            <Button variant="secondary" size="sm" onClick={() => void loadTelemetry()}>
              Retry
            </Button>
          }
        />
      ) : null}

      {loading && !health ? (
        <Card className="p-8 flex items-center justify-center">
          <LoadingSpinner label="Querying Express backend /api/health..." />
        </Card>
      ) : null}

      {health && overview ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-medium text-zinc-300">
                  <Server className="h-4 w-4 text-fuchsia-400" />
                  Backend API
                </span>
                <StatusPill
                  label={health.status === 'ok' ? 'Healthy' : 'Degraded'}
                  state={health.status === 'ok' ? 'ready' : 'warning'}
                />
              </div>
              <p className="font-mono text-xs text-zinc-400">
                {health.service} v{health.version} • uptime {health.uptimeSeconds}s
              </p>
              <Badge tone="purple">{health.phase}</Badge>
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-medium text-zinc-300">
                  <Database className="h-4 w-4 text-amber-400" />
                  Supabase Layer
                </span>
                <StatusPill
                  label={overview.supabase.status}
                  state={overview.supabase.configured ? 'ready' : 'warning'}
                />
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {overview.supabase.details}
              </p>
              <p className="text-[11px] font-mono text-zinc-500">
                Frontend Auth Client: {isSupabaseClientConfigured ? 'configured' : 'unconfigured'}
              </p>
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-medium text-zinc-300">
                  <Cpu className="h-4 w-4 text-violet-400" />
                  AI Core Registry
                </span>
                <StatusPill
                  label={overview.ai.status}
                  state={overview.ai.configured ? 'ready' : 'warning'}
                />
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {overview.ai.details}
              </p>
              {chatStatus ? (
                <p className="font-mono text-[11px] text-zinc-500">
                  Tokens: {chatStatus.tokenTelemetry.totalTokens} • Requests:{' '}
                  {chatStatus.tokenTelemetry.totalRequests}
                  {chatStatus.tokenTelemetry.lastLatencyMs !== null
                    ? ` • ${chatStatus.tokenTelemetry.lastLatencyMs}ms`
                    : ''}
                </p>
              ) : null}
            </Card>
          </div>

          <Card className="p-5">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <h3 className="font-display text-base font-semibold text-white">
                  Architecture Modules
                </h3>
              </div>
              <Badge tone="gold">{overview.activeModules.length} Modules</Badge>
            </div>

            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
              {overview.activeModules.map((mod) => (
                <div
                  key={mod.id}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{mod.name}</span>
                    <Badge tone={mod.status === 'active' ? 'emerald' : 'purple'}>
                      {mod.phaseTarget}
                    </Badge>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {mod.description}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}
