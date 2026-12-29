import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  glow?: boolean;
}

export function Card({ children, glow = false, className = '', ...props }: CardProps) {
  return (
    <div
      className={`rounded-2xl bg-[#111119]/85 backdrop-blur-2xl border border-white/[0.09] transition-colors duration-200 ${
        glow
          ? 'shadow-[0_0_48px_-16px_rgba(236,72,153,0.32),0_20px_48px_-24px_rgba(91,33,182,0.45)] ring-1 ring-inset ring-white/[0.04]'
          : 'shadow-xl shadow-black/45 ring-1 ring-inset ring-white/[0.03]'
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
