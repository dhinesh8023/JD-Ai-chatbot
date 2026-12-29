import { useState, type FormEvent } from 'react';
import { Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { Badge, Button, Card, ErrorBanner } from '@jd-ai/ui';
import type { AdminAuthResponse } from '@jd-ai/shared';
import { adminApi, AdminApiError } from '../services/adminApi';

export interface LoginPageProps {
  onSuccess: (auth: AdminAuthResponse) => void;
  sessionExpiredNotice?: string | null;
}

export function LoginPage({ onSuccess, sessionExpiredNotice }: LoginPageProps) {
  const [email, setEmail] = useState('admin@jd-ai.local');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(sessionExpiredNotice ?? null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    setError(null);
    try {
      const auth = await adminApi.login({
        email: email.trim(),
        password,
      });
      onSuccess(auth);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to sign in. Verify server availability and credentials.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 sm:p-6">
      <Card glow className="w-full max-w-md p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 via-fuchsia-600 to-amber-500 shadow-lg shadow-fuchsia-500/25">
            <Sparkles className="h-6 w-6 text-white" />
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            <Badge tone="magenta">JD-AI Admin</Badge>
            <Badge tone="gold">Private Control Center</Badge>
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            Administrator Sign In
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            Authorized access only. Public administrator registration is disabled.
          </p>
        </div>

        {error ? <ErrorBanner title="Authentication" message={error} /> : null}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor="admin-login-email"
              className="block text-xs font-medium text-zinc-300 mb-1.5"
            >
              Administrator Email
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                id="admin-login-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@jd-ai.local"
                className="w-full min-h-[44px] rounded-xl border border-white/10 bg-black/50 pl-10 pr-3 py-2.5 text-[15px] sm:text-sm text-white placeholder:text-zinc-500 focus:border-fuchsia-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-login-password"
              className="block text-xs font-medium text-zinc-300 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter administrator password"
                className="w-full rounded-xl border border-white/10 bg-black/50 pl-10 pr-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-fuchsia-500 focus:outline-none"
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={submitting || !email.trim() || !password}
            className="w-full min-h-[42px]"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{submitting ? 'Signing In...' : 'Sign In to Dashboard'}</span>
          </Button>
        </form>

        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] text-zinc-400 space-y-1">
          <p className="font-medium text-zinc-300">Security Enforcement</p>
          <p>
            Sessions use salted <span className="font-mono">scrypt</span> password verification, HttpOnly cookies, Bearer tokens, audit logging, and brute-force lockouts.
          </p>
        </div>
      </Card>
    </div>
  );
}
