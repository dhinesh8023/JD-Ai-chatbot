import { useEffect, useState, type FormEvent } from 'react';
import { Activity, Download, Key, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import type {
  AdminAuditEntry,
  AdminSessionInfo,
  AdminSystemConfig,
} from '@jd-ai/shared';
import { Badge, Button, Card, ErrorBanner, LoadingSpinner } from '@jd-ai/ui';
import { adminApi, AdminApiError } from '../services/adminApi';

type MonitoringData = Awaited<ReturnType<typeof adminApi.getMonitoring>>;

export function SecuritySection() {
  const [sessions, setSessions] = useState<AdminSessionInfo[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditEntry[]>([]);
  const [config, setConfig] = useState<AdminSystemConfig | null>(null);
  const [monitoring, setMonitoring] = useState<MonitoringData | null>(null);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordSaved, setPasswordSaved] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sessRes, logsRes, cfgRes, monRes] = await Promise.all([
        adminApi.listSessions(),
        adminApi.listAuditLogs(30),
        adminApi.getConfig(),
        adminApi.getMonitoring(),
      ]);
      setSessions(sessRes.sessions);
      setAuditLogs(logsRes.logs);
      setConfig(cfgRes);
      setMonitoring(monRes);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Failed to load security data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleExportBackup = async () => {
    setExportingBackup(true);
    setBackupStatus(null);
    setError(null);
    try {
      const snapshot = await adminApi.exportBackup();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jd-ai-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBackupStatus(
        `Exported ${snapshot.counts.knowledgeItems} knowledge items, ${snapshot.counts.documents} docs, ${snapshot.counts.conversations} threads (secrets excluded).`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Backup export failed.');
    } finally {
      setExportingBackup(false);
    }
  };

  const handlePasswordChange = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setPasswordSaved(false);
    try {
      await adminApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setPasswordSaved(true);
      await loadAll();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Password change failed.');
    }
  };

  const handleRevokeSession = async (id: string) => {
    try {
      await adminApi.revokeSession(id);
      await loadAll();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Revoke failed.');
    }
  };

  if (loading && !config) {
    return (
      <div className="py-16 flex justify-center">
        <LoadingSpinner label="Loading security telemetry..." />
      </div>
    );
  }

  return (
    <div className="space-y-6 min-w-0">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="emerald">Hardened Access</Badge>
          <Badge tone="magenta">Public Registration Disabled</Badge>
        </div>
        <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
          Security, Sessions &amp; Audit Logs
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-zinc-400">
          Manage administrator password rotation, active authentication sessions, and security audit trails.
        </p>
      </div>

      {error ? <ErrorBanner title="Security" message={error} /> : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Key className="h-5 w-5 text-amber-400" />
            <h3 className="font-display text-base font-semibold text-white">
              Rotate Administrator Password
            </h3>
          </div>
          {passwordSaved ? (
            <Badge tone="emerald">Password updated and hashed with scrypt.</Badge>
          ) : null}
          <form onSubmit={(e) => void handlePasswordChange(e)} className="space-y-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                New Password (minimum 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-sm text-white"
              />
            </div>
            <Button type="submit" size="sm">
              <Lock className="h-3.5 w-3.5" />
              Update Password
            </Button>
          </form>
        </Card>

        <Card className="p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h3 className="font-display text-base font-semibold text-white">
              Security Posture &amp; Active Sessions ({sessions.length})
            </h3>
          </div>
          <p className="text-xs text-zinc-400">
            Session TTL: <strong>{config?.security.sessionTtlHours ?? 24}h</strong> • Rate Limit:{' '}
            <strong>{config?.security.rateLimitMax ?? 100}/window</strong> • Strict CORS: Enabled
          </p>
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-zinc-200">{s.ipAddress}</span>
                    {s.current ? <Badge tone="emerald">Current</Badge> : null}
                  </div>
                  <p className="text-[11px] text-zinc-500 truncate">{s.userAgent}</p>
                </div>
                {!s.current ? (
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => void handleRevokeSession(s.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-fuchsia-400" />
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                System Monitoring, AI Guardrails &amp; Sanitized Backup
              </h3>
              <p className="text-xs text-zinc-400">
                Real-time request latency, prompt-injection defense counters, embedding cache hits, and secret-free JSON backup.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => void handleExportBackup()}
            disabled={exportingBackup}
          >
            <Download className="h-3.5 w-3.5" />
            {exportingBackup ? 'Exporting...' : 'Export JSON Backup'}
          </Button>
        </div>

        {backupStatus ? <Badge tone="emerald">{backupStatus}</Badge> : null}

        {monitoring ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <p className="text-zinc-400">API Requests / Avg Latency</p>
              <p className="mt-1 text-base font-semibold text-white">
                {monitoring.requests.total} • {monitoring.requests.avgLatencyMs}ms
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <p className="text-zinc-400">Embedding Cache (Hits/Size)</p>
              <p className="mt-1 text-base font-semibold text-emerald-300">
                {monitoring.embeddingCache.hits} hits / {monitoring.embeddingCache.size}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <p className="text-zinc-400">AI Abuse / Injection Blocked</p>
              <p className="mt-1 text-base font-semibold text-fuchsia-300">
                {monitoring.ai.blockedAbuseRequests} blocked / {monitoring.ai.flaggedInjectionAttempts} flagged
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <p className="text-zinc-400">5xx Errors / Outputs Redacted</p>
              <p className="mt-1 text-base font-semibold text-amber-300">
                {monitoring.requests.serverErrors5xx} err / {monitoring.ai.redactedOutputs} redacted
              </p>
            </div>
          </div>
        ) : null}
      </Card>

      <Card className="p-4 sm:p-5 space-y-3">
        <h3 className="font-display text-base font-semibold text-white">
          Security Audit Log
        </h3>
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1 text-xs">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={log.action.includes('failed') ? 'magenta' : 'purple'}>
                  {log.action}
                </Badge>
                <span className="text-zinc-200 font-mono">{log.resource}</span>
                <span className="text-zinc-400">by {log.adminEmail}</span>
              </div>
              <span className="text-[11px] text-zinc-500">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
