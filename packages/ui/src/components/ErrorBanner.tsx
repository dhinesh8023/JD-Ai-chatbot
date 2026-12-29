import type { ReactNode } from 'react';

export interface ErrorBannerProps {
  title?: string;
  message: string;
  action?: ReactNode;
}

export function ErrorBanner({ title = 'Notice', message, action }: ErrorBannerProps) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-gradient-to-r from-rose-500/15 via-rose-950/35 to-fuchsia-950/20 backdrop-blur-md px-3.5 sm:px-4 py-3 text-xs sm:text-sm text-rose-100 shadow-lg shadow-rose-950/30"
    >
      <div className="min-w-0 break-words">
        <span className="font-semibold text-white">{title}: </span>
        <span className="text-rose-100/95">{message}</span>
      </div>
      {action ? <div className="shrink-0 flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}
