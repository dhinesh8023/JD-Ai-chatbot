import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'purple' | 'magenta' | 'gold' | 'emerald' | 'rose';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-white/5 text-zinc-300 border-white/10',
  purple: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  magenta: 'bg-pink-500/15 text-pink-300 border-pink-500/30',
  gold: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  rose: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

export interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}

export function Badge({ children, tone = 'neutral', className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
