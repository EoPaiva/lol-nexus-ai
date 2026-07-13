'use client';

import { motion } from 'framer-motion';
import { useEffect, useState, type ReactElement } from 'react';

export interface LoadingDaggerProps {
  label?: string;
}

const DEFAULT_LABEL = 'Afiando as lâminas...';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Spinner de carregamento: uma adaga SVG desenhada à mão (lâmina, guarda e
 * cabo, ~6 paths) girando continuamente via framer-motion, com um label em
 * Cinzel abaixo. Sob `prefers-reduced-motion`, o giro é suprimido.
 */
export function LoadingDagger({ label = DEFAULT_LABEL }: LoadingDaggerProps): ReactElement {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mql = window.matchMedia(REDUCED_MOTION_QUERY);
    setReducedMotion(mql.matches);

    const handleChange = (event: MediaQueryListEvent): void => {
      setReducedMotion(event.matches);
    };

    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="loading-dagger"
      className="flex flex-col items-center gap-3"
    >
      <motion.svg
        viewBox="0 0 64 64"
        className="h-12 w-12 text-hextech-gold"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        animate={reducedMotion ? undefined : { rotate: 360 }}
        transition={
          reducedMotion ? undefined : { duration: 1.6, repeat: Infinity, ease: 'linear' }
        }
      >
        {/* lâmina */}
        <path d="M32 4 L37 26 L32 34 L27 26 Z" fill="currentColor" stroke="none" />
        <path d="M32 4 L32 26" />
        {/* guarda */}
        <path d="M18 34 L46 34" strokeWidth={3} />
        <path d="M18 34 L13 40" />
        <path d="M46 34 L51 40" />
        {/* cabo */}
        <path d="M27 34 L27 54 Q27 58 32 58 Q37 58 37 54 L37 34" />
      </motion.svg>
      <span className="whitespace-nowrap font-display text-xs uppercase tracking-[0.2em] text-parchment">
        {label}
      </span>
    </div>
  );
}
