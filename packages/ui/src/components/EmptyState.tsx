import type { ReactNode } from 'react';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center px-6 py-10 rounded-2xl border border-dashed border-white/10 bg-white/[0.02]">
      {icon ? (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/15 border border-violet-500/30 text-fuchsia-300">
          {icon}
        </div>
      ) : null}
      <h3 className="text-sm sm:text-base font-semibold text-white">{title}</h3>
      <p className="mt-1.5 max-w-md text-xs sm:text-sm text-zinc-400 leading-relaxed">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
