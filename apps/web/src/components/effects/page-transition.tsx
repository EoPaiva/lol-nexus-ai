'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactElement, type ReactNode } from 'react';

export interface PageTransitionProps {
  children: ReactNode;
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

// Corte diagonal de adaga: revela o conteúdo de canto a canto.
const DAGGER_CLIP_HIDDEN = 'polygon(0 0, 0 0, 0% 100%, 0% 100%)';
const DAGGER_CLIP_VISIBLE = 'polygon(0 0, 100% 0, 100% 100%, 0% 100%)';

/**
 * Envolve o conteúdo de uma página com uma animação de entrada: corte em
 * clip-path diagonal (~400ms) combinado com fade, via AnimatePresence.
 * Sob `prefers-reduced-motion`, degrada para um fade simples.
 */
export function PageTransition({ children }: PageTransitionProps): ReactElement {
  const pathname = usePathname();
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
    <AnimatePresence mode="wait">
      <motion.div
        key={pathname}
        data-testid="page-transition"
        initial={
          reducedMotion
            ? { opacity: 0 }
            : { opacity: 0, clipPath: DAGGER_CLIP_HIDDEN }
        }
        animate={
          reducedMotion
            ? { opacity: 1 }
            : { opacity: 1, clipPath: DAGGER_CLIP_VISIBLE }
        }
        exit={{ opacity: 0 }}
        transition={{ duration: 0.4, ease: 'easeInOut' }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
