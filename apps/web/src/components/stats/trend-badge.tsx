'use client';

import type { ReactElement } from 'react';

import type { PerformanceTrend } from '@/lib/api-types';

export interface TrendBadgeProps {
  classification: PerformanceTrend;
  delta: number;
}

interface TrendVisual {
  arrow: string;
  label: string;
  toneClass: string;
}

// Dados insuficientes não tem seta/cor definida no brief — usamos "?" em
// aço (mesmo tom neutro de "estável"/"oscilando"), já que semanticamente
// não é nem alta (dourado) nem queda (carmesim).
const TREND_VISUALS: Record<PerformanceTrend, TrendVisual> = {
  subindo: { arrow: '↑', label: 'Subindo', toneClass: 'border-hextech-gold text-hextech-gold' },
  caindo: { arrow: '↓', label: 'Caindo', toneClass: 'border-blood text-blood-bright' },
  estavel: { arrow: '→', label: 'Estável', toneClass: 'border-steel text-steel' },
  oscilando: { arrow: '〰', label: 'Oscilando', toneClass: 'border-steel text-steel' },
  dados_insuficientes: {
    arrow: '?',
    label: 'Dados insuficientes',
    toneClass: 'border-steel text-steel',
  },
};

/**
 * Pill Hextech com a tendência de performance: seta + label em pt-BR,
 * coloridos por `classification` (dourado para alta, carmesim para queda,
 * aço para estável/oscilando/dados insuficientes). O `delta` numérico fica
 * disponível via `title` (tooltip nativo), sem poluir o texto visível.
 */
export function TrendBadge({ classification, delta }: TrendBadgeProps): ReactElement {
  const visual = TREND_VISUALS[classification];

  return (
    <span
      data-testid="trend-badge"
      data-classification={classification}
      title={`${delta}`}
      className={[
        'clip-hex inline-flex items-center gap-1.5 border bg-panel px-3 py-1',
        'font-display text-xs uppercase tracking-[0.1em]',
        visual.toneClass,
      ].join(' ')}
    >
      <span aria-hidden="true">{visual.arrow}</span>
      <span>{visual.label}</span>
    </span>
  );
}
