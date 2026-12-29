export interface LoadingSpinnerProps {
  label?: string;
  size?: 'sm' | 'md';
}

export function LoadingSpinner({ label, size = 'md' }: LoadingSpinnerProps) {
  const dim = size === 'sm' ? 'h-4 w-4 border-2' : 'h-6 w-6 border-2';
  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2.5 text-zinc-300"
    >
      <span
        className={`${dim} animate-spin motion-reduce:animate-none rounded-full border-violet-500/30 border-t-fuchsia-400 border-r-amber-400/70`}
        aria-hidden="true"
      />
      {label ? <span className="text-xs sm:text-sm">{label}</span> : null}
    </div>
  );
}
