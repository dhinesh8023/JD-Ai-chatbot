import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  glow?: boolean;
}

export function Card({ children, glow = false, className = '', ...props }: CardProps) {
  return (
    <div
      className={`rounded-2xl bg-[#111119]/85 backdrop-blur-xl border border-white/10 ${
        glow ? 'shadow-[0_0_40px_-15px_rgba(236,72,153,0.35)]' : 'shadow-xl shadow-black/40'
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
