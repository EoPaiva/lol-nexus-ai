'use client';

import { motion } from 'framer-motion';
import { useEffect, useState, type ReactElement } from 'react';

import { AnimatedCounter } from './animated-counter';

export interface RadialGaugeProps {
  value: number;
  max?: number;
  label: string;
  size?: number;
}

const DEFAULT_MAX = 100;
const DEFAULT_SIZE = 160;
const STROKE_WIDTH = 12;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

// Medidor de 3/4 de círculo: 270° de arco, deixando um vão de 90° centrado
// embaixo. Girar 135° a partir do início padrão do dash (3h) posiciona o
// começo do arco perto das 8h, varrendo em sentido horário até perto das 4h.
const SWEEP_DEGREES = 270;
const ROTATE_DEG = 135;

// Mesmos valores de `--color-steel` / `--color-hextech-gold` / `--color-blood`
// definidos em globals.css, copiados aqui como RGB porque a interpolação de
// cor do framer-motion precisa de canais numéricos — não é possível
// interpolar uma referência `var(--...)`. Nenhuma cor nova é inventada.
const STEEL_RGB: [number, number, number] = [0xa0, 0xa7, 0xb0];
const GOLD_RGB: [number, number, number] = [0xc8, 0xaa, 0x6e];
const BLOOD_RGB: [number, number, number] = [0xc8, 0x32, 0x3c];

function mixChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

/**
 * Interpola aço→dourado→carmesim conforme `ratio` (0..1 = value/max),
 * aço→dourado na primeira metade e dourado→carmesim na segunda.
 */
export function gaugeFillColor(ratio: number): string {
  const clamped = Math.max(0, Math.min(1, ratio));
  const [fromRgb, toRgb, localT] =
    clamped <= 0.5
      ? [STEEL_RGB, GOLD_RGB, clamped / 0.5]
      : [GOLD_RGB, BLOOD_RGB, (clamped - 0.5) / 0.5];

  const r = mixChannel(fromRgb[0], toRgb[0], localT);
  const g = mixChannel(fromRgb[1], toRgb[1], localT);
  const b = mixChannel(fromRgb[2], toRgb[2], localT);

  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Medidor Hextech de 3/4 de círculo: arco de fundo estático (aço, opacidade
 * reduzida) e um arco de preenchimento cuja extensão é proporcional a
 * `value / max` e cuja cor interpola aço→dourado→carmesim conforme essa
 * mesma proporção. A revelação do preenchimento dispara ao entrar na
 * viewport (`whileInView`, `viewport={{ once: true }}`). Sob
 * `prefers-reduced-motion`, o arco final e o número são renderizados direto,
 * sem depender de scroll nem de animação.
 */
export function RadialGauge({
  value,
  max = DEFAULT_MAX,
  label,
  size = DEFAULT_SIZE,
}: RadialGaugeProps): ReactElement {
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

  const radius = (size - STROKE_WIDTH) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const fullCircumference = 2 * Math.PI * radius;
  const arcLength = fullCircumference * (SWEEP_DEGREES / 360);
  const gapLength = fullCircumference - arcLength;

  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const filledLength = arcLength * ratio;
  const targetOffset = arcLength - filledLength;
  const fillColor = gaugeFillColor(ratio);

  const dashArray = `${arcLength} ${gapLength}`;
  const rotateTransform = `rotate(${ROTATE_DEG} ${cx} ${cy})`;

  return (
    <div
      data-testid="radial-gauge"
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          data-testid="radial-gauge-track"
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="var(--color-steel)"
          strokeOpacity={0.25}
          strokeWidth={STROKE_WIDTH}
          strokeLinecap="round"
          strokeDasharray={dashArray}
          transform={rotateTransform}
        />
        {reducedMotion ? (
          <circle
            data-testid="radial-gauge-fill"
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke={fillColor}
            strokeWidth={STROKE_WIDTH}
            strokeLinecap="round"
            strokeDasharray={dashArray}
            strokeDashoffset={targetOffset}
            transform={rotateTransform}
          />
        ) : (
          <motion.circle
            data-testid="radial-gauge-fill"
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke={fillColor}
            strokeWidth={STROKE_WIDTH}
            strokeLinecap="round"
            strokeDasharray={dashArray}
            transform={rotateTransform}
            initial={{ strokeDashoffset: arcLength }}
            whileInView={{ strokeDashoffset: targetOffset }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ type: 'spring', stiffness: 90, damping: 18, restDelta: 0.5 }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
        <span className="font-display text-lg text-parchment">
          <AnimatedCounter value={value} decimals={0} />
        </span>
        <span className="text-center text-[0.65rem] uppercase tracking-[0.15em] text-steel">
          {label}
        </span>
      </div>
    </div>
  );
}
