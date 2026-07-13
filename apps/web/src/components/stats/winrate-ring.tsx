'use client';

import { animate, motion, useMotionValue } from 'framer-motion';
import { useEffect, useId, useState, type ReactElement } from 'react';

import { AnimatedCounter } from './animated-counter';

export interface WinrateRingProps {
  winratePct: number;
  matches: number;
  size?: number;
}

const DEFAULT_SIZE = 140;
const STROKE_WIDTH = 10;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Anel de winrate: trilha em aço escuro (opacidade reduzida) e um arco
 * animado dourado→carmesim (gradiente linear) proporcional a `winratePct`,
 * desenhado via `stroke-dasharray`/`stroke-dashoffset`. No centro, o
 * percentual (via `AnimatedCounter`) e a contagem de partidas. Sob
 * `prefers-reduced-motion`, o offset final é aplicado direto, sem animar.
 */
export function WinrateRing({
  winratePct,
  matches,
  size = DEFAULT_SIZE,
}: WinrateRingProps): ReactElement {
  const gradientId = useId();
  const radius = (size - STROKE_WIDTH) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedPct = Math.max(0, Math.min(100, winratePct));
  const finalOffset = circumference * (1 - clampedPct / 100);

  const dashOffset = useMotionValue(circumference);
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

  useEffect(() => {
    if (reducedMotion) {
      dashOffset.set(finalOffset);
      return;
    }

    const controls = animate(dashOffset, finalOffset, {
      type: 'spring',
      stiffness: 120,
      damping: 20,
      restDelta: 0.5,
    });

    return () => controls.stop();
  }, [finalOffset, reducedMotion, dashOffset]);

  return (
    <div
      data-testid="winrate-ring"
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--color-hextech-gold)" />
            <stop offset="100%" stopColor="var(--color-blood)" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-steel)"
          strokeOpacity={0.25}
          strokeWidth={STROKE_WIDTH}
        />
        <motion.circle
          data-testid="winrate-ring-arc"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={STROKE_WIDTH}
          strokeLinecap="round"
          strokeDasharray={circumference}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ strokeDashoffset: dashOffset }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
        <span className="font-display text-xl text-parchment">
          <AnimatedCounter value={clampedPct} decimals={0} suffix="%" />
        </span>
        <span className="text-xs text-steel">{matches} partidas</span>
      </div>
    </div>
  );
}
