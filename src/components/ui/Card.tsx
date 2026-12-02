import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  tone?: 'light' | 'dark';
  children: ReactNode;
}

const PADDING_CLASSES = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
};

const TONE_CLASSES = {
  light: 'bg-white border border-zinc-200 text-zinc-900',
  dark: 'bg-zinc-900 border border-zinc-800 text-zinc-100',
};

export function Card({
  padding = 'md',
  tone = 'light',
  className = '',
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={['rounded-xl', TONE_CLASSES[tone], PADDING_CLASSES[padding], className]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </div>
  );
}
