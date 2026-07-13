'use client';

import { animate, useMotionValue, useMotionValueEvent } from 'framer-motion';
import { useEffect, useState, type ReactElement } from 'react';

export interface AnimatedCounterProps {
  value: number;
  decimals?: number;
  suffix?: string;
  durationMs?: number;
}

const DEFAULT_DECIMALS = 0;
const DEFAULT_SUFFIX = '';
const DEFAULT_DURATION_MS = 1200;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Conta de 0 até `value` usando um `MotionValue` do framer-motion
 * (`useMotionValue` + `animate`), exibindo o número corrente com `decimals`
 * casas decimais e `suffix` opcional, em fonte tabular (`tabular-nums`) para
 * não "dançar" de largura durante a contagem. Sob `prefers-reduced-motion`,
 * pula direto para `value`, sem animar.
 */
export function AnimatedCounter({
  value,
  decimals = DEFAULT_DECIMALS,
  suffix = DEFAULT_SUFFIX,
  durationMs = DEFAULT_DURATION_MS,
}: AnimatedCounterProps): ReactElement {
  const motionValue = useMotionValue(0);
  const [display, setDisplay] = useState(0);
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

  useMotionValueEvent(motionValue, 'change', (latest) => {
    setDisplay(latest);
  });

  useEffect(() => {
    if (reducedMotion) {
      motionValue.set(value);
      return;
    }

    const controls = animate(motionValue, value, {
      duration: durationMs / 1000,
      ease: 'easeOut',
    });

    return () => controls.stop();
  }, [value, durationMs, reducedMotion, motionValue]);

  return (
    <span data-testid="animated-counter" className="tabular-nums">
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
}
