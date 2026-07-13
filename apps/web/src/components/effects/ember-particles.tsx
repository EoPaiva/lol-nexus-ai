'use client';

import type { ReactElement } from 'react';

export interface EmberParticlesProps {
  density?: number;
  className?: string;
}

const DEFAULT_DENSITY = 24;

/**
 * Deriva uma posição/atraso/duração/tamanho determinísticos a partir do
 * índice da partícula — nunca `Math.random()` no corpo do componente, para
 * manter o SSR (hidratação) determinístico.
 */
function particleStyle(index: number): {
  left: string;
  size: number;
  duration: number;
  delay: number;
  color: string;
} {
  const left = (index * 37) % 100;
  const size = 2 + (index % 4); // 2..5px
  const duration = 4 + ((index * 17) % 50) / 10; // 4s..8.9s
  const delay = ((index * 53) % 100) / 10; // 0s..9.9s
  const color = index % 2 === 0 ? 'var(--color-blood)' : 'var(--color-blood-bright)';

  return { left: `${left}%`, size, duration, delay, color };
}

/**
 * Brasas carmesim subindo (keyframe `ember-rise`, já definida em
 * globals.css). Sob `prefers-reduced-motion: reduce`, a própria regra
 * global de `globals.css` congela a animação (opacidade fixa) — nenhum
 * tratamento adicional em JS é necessário aqui.
 */
export function EmberParticles({
  density = DEFAULT_DENSITY,
  className = '',
}: EmberParticlesProps): ReactElement {
  const particles = Array.from({ length: density }, (_, index) => index);

  return (
    <div
      aria-hidden="true"
      data-testid="ember-particles"
      className={['pointer-events-none absolute inset-0 overflow-hidden', className]
        .filter(Boolean)
        .join(' ')}
    >
      {particles.map((index) => {
        const { left, size, duration, delay, color } = particleStyle(index);

        return (
          <span
            key={index}
            data-testid="ember-particle"
            className="absolute bottom-0 rounded-full"
            style={{
              left,
              width: `${size}px`,
              height: `${size}px`,
              backgroundColor: color,
              animation: `ember-rise ${duration}s linear infinite`,
              animationDelay: `${delay}s`,
            }}
          />
        );
      })}
    </div>
  );
}
