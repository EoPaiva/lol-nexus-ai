'use client';

import { motion } from 'framer-motion';
import { useEffect, useState, type ReactElement } from 'react';

import type { DamageDistribution } from '@/lib/api-types';

export interface DamageDistributionBarsProps {
  distribution: DamageDistribution;
}

export interface DamagePercentages {
  physical: number;
  magic: number;
  true: number;
}

export interface DamageBarDatum {
  key: 'physical' | 'magic' | 'true';
  label: string;
  color: string;
  pct: number;
}

const STAGGER_DELAY_S = 0.15;
const BAR_DURATION_S = 0.8;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

// Único tom novo pedido pelo plano (ainda não existe token em globals.css
// para "mágico"): #7FB3D5, usado literalmente aqui e em nenhum outro lugar.
export const DAMAGE_MAGIC_COLOR = '#7FB3D5';

function roundPct(value: number): number {
  return Math.round(value);
}

/**
 * Converte valores absolutos de dano em percentuais (0-100) do total.
 * Quando a soma é zero (nenhum dano registrado), retorna 0% para as três
 * categorias em vez de dividir por zero.
 */
export function computeDamagePercentages(distribution: DamageDistribution): DamagePercentages {
  const total = distribution.physical + distribution.magic + distribution.true;
  if (total <= 0) {
    return { physical: 0, magic: 0, true: 0 };
  }

  return {
    physical: roundPct((distribution.physical / total) * 100),
    magic: roundPct((distribution.magic / total) * 100),
    true: roundPct((distribution.true / total) * 100),
  };
}

/**
 * Monta os 3 datums de barra (rótulo pt-BR, cor do tema, percentual) na
 * ordem Físico → Mágico → Verdadeiro exigida pelo brief.
 */
export function buildDamageBars(distribution: DamageDistribution): DamageBarDatum[] {
  const pct = computeDamagePercentages(distribution);
  return [
    { key: 'physical', label: 'Físico', color: 'var(--color-blood)', pct: pct.physical },
    { key: 'magic', label: 'Mágico', color: DAMAGE_MAGIC_COLOR, pct: pct.magic },
    { key: 'true', label: 'Verdadeiro', color: 'var(--color-parchment)', pct: pct.true },
  ];
}

/**
 * 3 barras horizontais Hextech com a distribuição de dano físico/mágico/
 * verdadeiro: largura animada de 0% até o percentual real, com stagger
 * entre barras, e o percentual como rótulo à direita. Sob
 * `prefers-reduced-motion`, a largura final é aplicada direto, sem animar.
 * Distribuição totalmente zerada mostra um estado vazio elegante em vez de
 * três barras vazias.
 */
export function DamageDistributionBars({
  distribution,
}: DamageDistributionBarsProps): ReactElement {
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

  const total = distribution.physical + distribution.magic + distribution.true;

  if (total <= 0) {
    return (
      <div data-testid="damage-distribution-bars-empty" className="text-sm text-steel">
        Sem dados de dano registrados.
      </div>
    );
  }

  const bars = buildDamageBars(distribution);

  return (
    <div data-testid="damage-distribution-bars" className="flex flex-col gap-3">
      {bars.map((bar, index) => (
        <div key={bar.key} className="flex items-center gap-3">
          <span className="w-20 shrink-0 text-xs uppercase tracking-[0.08em] text-steel">
            {bar.label}
          </span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-steel/15">
            {reducedMotion ? (
              <div
                data-testid={`damage-bar-${bar.key}`}
                className="h-full rounded-full"
                style={{ width: `${bar.pct}%`, backgroundColor: bar.color }}
              />
            ) : (
              <motion.div
                data-testid={`damage-bar-${bar.key}`}
                className="h-full rounded-full"
                style={{ backgroundColor: bar.color }}
                initial={{ width: '0%' }}
                animate={{ width: `${bar.pct}%` }}
                transition={{
                  duration: BAR_DURATION_S,
                  delay: index * STAGGER_DELAY_S,
                  ease: 'easeOut',
                }}
              />
            )}
          </div>
          <span
            data-testid={`damage-bar-pct-${bar.key}`}
            className="w-12 shrink-0 text-right text-xs tabular-nums text-parchment"
          >
            {bar.pct}%
          </span>
        </div>
      ))}
    </div>
  );
}
