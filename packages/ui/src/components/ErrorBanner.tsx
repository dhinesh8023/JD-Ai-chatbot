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
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-200"
    >
      <div>
        <span className="font-semibold text-rose-100">{title}: </span>
        <span>{message}</span>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
