export interface StatusPillProps {
  label: string;
  state: 'ready' | 'warning' | 'error' | 'idle';
}

const DOT_STYLES: Record<StatusPillProps['state'], string> = {
  ready: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]',
  warning: 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]',
  error: 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.9)]',
  idle: 'bg-violet-400 shadow-[0_0_8px_rgba(167,139,250,0.8)]',
};

export function StatusPill({ label, state }: StatusPillProps) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-white/5 border border-white/10 px-3 py-1 text-xs text-zinc-200">
      <span className={`h-2 w-2 rounded-full ${DOT_STYLES[state]}`} />
      <span>{label}</span>
    </span>
  );
}
