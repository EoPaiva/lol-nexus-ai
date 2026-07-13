'use client';

import type { ReactElement, ReactNode } from 'react';

export type HextechTone = 'gold' | 'blood' | 'steel';

export interface HextechFrameProps {
  children: ReactNode;
  tone?: HextechTone;
  glow?: boolean;
  className?: string;
}

const TONE_BORDER_CLASS: Record<HextechTone, string> = {
  gold: 'border-hextech-gold',
  blood: 'border-blood',
  steel: 'border-steel',
};

const TONE_GLOW_CLASS: Record<HextechTone, string> = {
  gold: 'hover:shadow-[0_0_18px_var(--color-hextech-gold)]',
  blood: 'hover:shadow-[0_0_18px_var(--color-blood)]',
  steel: 'hover:shadow-[0_0_18px_var(--color-steel)]',
};

/**
 * Contêiner padrão de todo card do dashboard: painel com chanfro hextech
 * (`.clip-hex`), borda colorida pelo `tone`, detalhe dourado no canto e
 * glow opcional no hover.
 */
export function HextechFrame({
  children,
  tone = 'gold',
  glow = false,
  className = '',
}: HextechFrameProps): ReactElement {
  const classes = [
    'relative clip-hex border bg-panel transition-shadow duration-200',
    TONE_BORDER_CLASS[tone],
    glow ? TONE_GLOW_CLASS[tone] : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div data-testid="hextech-frame" data-tone={tone} className={classes}>
      <span
        aria-hidden="true"
        data-testid="hextech-frame-corner"
        className="pointer-events-none absolute left-0 top-0 h-3 w-3 bg-hextech-gold"
        style={{ clipPath: 'polygon(0 0, 100% 0, 0 100%)' }}
      />
      {children}
    </div>
  );
}
