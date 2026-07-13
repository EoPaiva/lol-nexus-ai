'use client';

import Image from 'next/image';
import { motion } from 'framer-motion';
import { useEffect, useState, type ReactElement } from 'react';

export interface KenBurnsSplashProps {
  src: string;
  alt: string;
  focusY?: string;
  overlay?: boolean;
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Splash de fundo com efeito Ken Burns (zoom lento e contínuo) via
 * framer-motion, mais um overlay em degradê para garantir legibilidade de
 * texto sobreposto. Sob `prefers-reduced-motion`, o zoom vira estático
 * (fade simples, sem escala animada).
 */
export function KenBurnsSplash({
  src,
  alt,
  focusY = '50%',
  overlay = true,
}: KenBurnsSplashProps): ReactElement {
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
    <div data-testid="ken-burns-splash" className="relative h-full w-full overflow-hidden">
      <motion.div
        className="absolute inset-0"
        initial={{ scale: 1.05, opacity: 0 }}
        animate={
          reducedMotion ? { scale: 1, opacity: 1 } : { scale: [1.05, 1.12], opacity: 1 }
        }
        transition={
          reducedMotion
            ? { duration: 0.4, ease: 'easeOut' }
            : {
                opacity: { duration: 0.4, ease: 'easeOut' },
                scale: { duration: 20, ease: 'easeOut', repeat: Infinity, repeatType: 'reverse' },
              }
        }
      >
        <Image
          src={src}
          alt={alt}
          fill
          sizes="100vw"
          priority
          style={{ objectFit: 'cover', objectPosition: `50% ${focusY}` }}
        />
      </motion.div>
      {overlay ? (
        <div
          aria-hidden="true"
          data-testid="ken-burns-overlay"
          className="absolute inset-0 bg-gradient-to-t from-abyss via-abyss/40 to-transparent"
        />
      ) : null}
    </div>
  );
}
