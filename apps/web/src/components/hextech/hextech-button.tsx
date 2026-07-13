'use client';

import Link from 'next/link';
import type { ReactElement, ReactNode } from 'react';

export type HextechButtonTone = 'gold' | 'blood';

export interface HextechButtonProps {
  children: ReactNode;
  onClick?: () => void;
  href?: string;
  tone?: HextechButtonTone;
  disabled?: boolean;
}

const TONE_CLASS: Record<HextechButtonTone, string> = {
  gold: 'border-hextech-gold text-hextech-gold hover:bg-hextech-gold hover:text-abyss',
  blood: 'border-blood text-blood-bright hover:bg-blood hover:text-parchment',
};

const BASE_CLASS =
  'clip-hex inline-flex items-center justify-center border px-6 py-2 font-display text-sm uppercase tracking-[0.15em] transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent';

/**
 * Botão de ação padrão do dashboard. Renderiza um `next/link` (navegação
 * client-side, sem recarregar a página) quando `href` é informado, ou um
 * `<button>` caso contrário. Nunca navega quando `disabled` está ativo.
 */
export function HextechButton({
  children,
  onClick,
  href,
  tone = 'gold',
  disabled = false,
}: HextechButtonProps): ReactElement {
  const classes = [BASE_CLASS, TONE_CLASS[tone]].join(' ');

  if (href && !disabled) {
    return (
      <Link
        href={href}
        onClick={onClick}
        data-testid="hextech-button"
        data-tone={tone}
        className={classes}
      >
        {children}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid="hextech-button"
      data-tone={tone}
      className={classes}
    >
      {children}
    </button>
  );
}
