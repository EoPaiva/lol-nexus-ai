'use client';

import { motion } from 'framer-motion';
import { useEffect, useId, useState, type ReactElement } from 'react';

export interface GoldCurveChartProps {
  curve: Array<{ timestamp: number; totalGold: number }>;
  height?: number;
}

type GoldPoint = { timestamp: number; totalGold: number };

const DEFAULT_HEIGHT = 220;
const CHART_WIDTH = 600;
const MARGIN = { top: 16, right: 16, bottom: 28, left: 44 };
const POWER_SPIKE_THRESHOLD = 1500;
const LINE_DRAW_DURATION_S = 1.2;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const Y_TICK_COUNT = 4;
const X_TICK_COUNT = 4;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Escala um timestamp (ms) para uma posição X dentro de [0, width], usando
 * `minTimestamp`/`maxTimestamp` como domínio. Um domínio degenerado (curva
 * de um único ponto, ou todos os pontos no mesmo timestamp) colapsa em x=0
 * em vez de dividir por zero.
 */
export function goldCurveX(
  timestamp: number,
  minTimestamp: number,
  maxTimestamp: number,
  width: number
): number {
  const span = maxTimestamp - minTimestamp;
  if (span <= 0) {
    return 0;
  }
  return round2(((timestamp - minTimestamp) / span) * width);
}

/**
 * Escala um valor de ouro para uma posição Y dentro de [0, height], com 0 de
 * ouro na base (y=height) e `maxGold` no topo (y=0). Curvas totalmente
 * zeradas (`maxGold <= 0`) colapsam a linha inteira na base, sem dividir por
 * zero.
 */
export function goldCurveY(totalGold: number, maxGold: number, height: number): number {
  if (maxGold <= 0) {
    return height;
  }
  const ratio = Math.max(0, Math.min(1, totalGold / maxGold));
  return round2(height - ratio * height);
}

/**
 * Constrói o `d` do path SVG da linha de ouro, escalando timestamps para X
 * e `totalGold` para Y dentro de [0,width]x[0,height]. Curva vazia retorna
 * string vazia; curva de um único ponto retorna apenas um "moveto" (sem
 * segmento de linha) — nenhum dos dois casos lança exceção.
 */
export function buildGoldPath(curve: GoldPoint[], width: number, height: number): string {
  if (curve.length === 0) {
    return '';
  }

  const timestamps = curve.map((point) => point.timestamp);
  const minTimestamp = Math.min(...timestamps);
  const maxTimestamp = Math.max(...timestamps);
  const maxGold = Math.max(...curve.map((point) => point.totalGold), 0);

  return curve
    .map((point, index) => {
      const x = goldCurveX(point.timestamp, minTimestamp, maxTimestamp, width);
      const y = goldCurveY(point.totalGold, maxGold, height);
      return `${index === 0 ? 'M' : 'L'}${x},${y}`;
    })
    .join(' ');
}

/**
 * Fecha o path da linha de ouro numa área preenchível: desce até a base
 * (`height`) na última coordenada X e volta até a base na primeira,
 * fechando o polígono com `Z`. Curvas com menos de 2 pontos não formam uma
 * área e retornam string vazia.
 */
export function buildGoldAreaPath(curve: GoldPoint[], width: number, height: number): string {
  const linePath = buildGoldPath(curve, width, height);
  const first = curve[0];
  const last = curve[curve.length - 1];
  if (linePath === '' || curve.length < 2 || !first || !last) {
    return '';
  }

  const timestamps = curve.map((point) => point.timestamp);
  const minTimestamp = Math.min(...timestamps);
  const maxTimestamp = Math.max(...timestamps);
  const firstX = goldCurveX(first.timestamp, minTimestamp, maxTimestamp, width);
  const lastX = goldCurveX(last.timestamp, minTimestamp, maxTimestamp, width);

  return `${linePath} L${lastX},${height} L${firstX},${height} Z`;
}

/**
 * Detecta "power spikes": timestamps dos pontos cujo delta de ouro em
 * relação ao ponto anterior é >= 1500 — mesmo limiar usado pelo backend
 * (`POWER_SPIKE_GOLD_DELTA_THRESHOLD` em `gold-engine.ts`).
 */
export function detectSpikes(curve: GoldPoint[]): number[] {
  const spikes: number[] = [];

  for (let i = 1; i < curve.length; i++) {
    const previous = curve[i - 1];
    const current = curve[i];
    if (!previous || !current) {
      continue;
    }
    const delta = current.totalGold - previous.totalGold;
    if (delta >= POWER_SPIKE_THRESHOLD) {
      spikes.push(current.timestamp);
    }
  }

  return spikes;
}

/**
 * Delta de ouro do ponto em `timestamp` em relação ao ponto anterior na
 * curva (usado no texto do `<title>` do marcador de spike). Retorna 0
 * quando o timestamp não existe na curva ou é o primeiro ponto.
 */
export function spikeDelta(curve: GoldPoint[], timestamp: number): number {
  const index = curve.findIndex((point) => point.timestamp === timestamp);
  if (index <= 0) {
    return 0;
  }
  const current = curve[index];
  const previous = curve[index - 1];
  if (!current || !previous) {
    return 0;
  }
  return current.totalGold - previous.totalGold;
}

/** Formata ouro em notação compacta: `12500` -> `"12.5k"`, `800` -> `"800"`. */
export function formatCompactGold(value: number): string {
  if (value >= 1000) {
    const thousands = value / 1000;
    const rounded = Number.isInteger(thousands) ? thousands : round2(thousands);
    return `${rounded}k`;
  }
  return `${Math.round(value)}`;
}

/** Formata um timestamp em ms como minuto de partida com dois dígitos: `"05"`. */
export function formatMinuteTick(timestampMs: number): string {
  const minutes = Math.floor(timestampMs / 60000);
  return minutes < 10 ? `0${minutes}` : `${minutes}`;
}

/** Gera `tickCount + 1` marcas de ouro igualmente espaçadas entre 0 e `maxGold`. */
export function buildGoldYTicks(maxGold: number, tickCount = Y_TICK_COUNT): number[] {
  if (maxGold <= 0) {
    return [0];
  }
  const ticks: number[] = [];
  for (let i = 0; i <= tickCount; i++) {
    ticks.push(round2((maxGold / tickCount) * i));
  }
  return ticks;
}

/** Gera `tickCount + 1` marcas de timestamp igualmente espaçadas entre min e max. */
export function buildGoldXTicks(
  minTimestamp: number,
  maxTimestamp: number,
  tickCount = X_TICK_COUNT
): number[] {
  const span = maxTimestamp - minTimestamp;
  if (span <= 0) {
    return [minTimestamp];
  }
  const ticks: number[] = [];
  for (let i = 0; i <= tickCount; i++) {
    ticks.push(round2(minTimestamp + (span / tickCount) * i));
  }
  return ticks;
}

/**
 * Curva de ouro Hextech: área com gradiente dourado→transparente e linha
 * dourada com desenho progressivo (`pathLength` 0→1, ~1.2s via
 * framer-motion), eixo X em minutos e eixo Y em notação compacta (k).
 * Power spikes (delta de ouro >= 1500 entre pontos consecutivos) são
 * marcados com um losango carmesim com `<title>` nativo. Sob
 * `prefers-reduced-motion`, a linha é renderizada já completa, sem animar.
 * Curva vazia mostra um estado vazio elegante em vez de tentar desenhar
 * eixos sobre um domínio inexistente.
 */
export function GoldCurveChart({
  curve,
  height = DEFAULT_HEIGHT,
}: GoldCurveChartProps): ReactElement {
  const gradientId = useId();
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

  if (curve.length === 0) {
    return (
      <div
        data-testid="gold-curve-chart-empty"
        className="flex items-center justify-center border border-steel/20 bg-panel/40 text-sm text-steel"
        style={{ height }}
      >
        Sem dados de ouro para esta partida.
      </div>
    );
  }

  const plotWidth = CHART_WIDTH - MARGIN.left - MARGIN.right;
  const plotHeight = height - MARGIN.top - MARGIN.bottom;

  const timestamps = curve.map((point) => point.timestamp);
  const minTimestamp = Math.min(...timestamps);
  const maxTimestamp = Math.max(...timestamps);
  const maxGold = Math.max(...curve.map((point) => point.totalGold), 0);

  const linePath = buildGoldPath(curve, plotWidth, plotHeight);
  const areaPath = buildGoldAreaPath(curve, plotWidth, plotHeight);
  const spikeTimestamps = detectSpikes(curve);
  const yTicks = buildGoldYTicks(maxGold);
  const xTicks = buildGoldXTicks(minTimestamp, maxTimestamp);

  const spikePoints = spikeTimestamps
    .map((timestamp) => curve.find((point) => point.timestamp === timestamp))
    .filter((point): point is GoldPoint => point !== undefined);

  return (
    <div data-testid="gold-curve-chart">
      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${height}`}
        width="100%"
        height={height}
        role="img"
        aria-label="Curva de ouro ao longo da partida"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-hextech-gold)" stopOpacity={0.45} />
            <stop offset="100%" stopColor="var(--color-hextech-gold)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <g transform={`translate(${MARGIN.left},${MARGIN.top})`}>
          {yTicks.map((tick) => {
            const y = goldCurveY(tick, maxGold, plotHeight);
            return (
              <g key={`y-${tick}`}>
                <line
                  x1={0}
                  y1={y}
                  x2={plotWidth}
                  y2={y}
                  stroke="var(--color-steel)"
                  strokeOpacity={0.12}
                />
                <text
                  x={-8}
                  y={y}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fontSize={9}
                  fill="var(--color-steel)"
                >
                  {formatCompactGold(tick)}
                </text>
              </g>
            );
          })}
          {xTicks.map((tick) => {
            const x = goldCurveX(tick, minTimestamp, maxTimestamp, plotWidth);
            return (
              <text
                key={`x-${tick}`}
                x={x}
                y={plotHeight + 16}
                textAnchor="middle"
                fontSize={9}
                fill="var(--color-steel)"
              >
                {formatMinuteTick(tick)}
              </text>
            );
          })}
          {areaPath !== '' ? <path d={areaPath} fill={`url(#${gradientId})`} stroke="none" /> : null}
          {reducedMotion ? (
            <path
              data-testid="gold-curve-line"
              d={linePath}
              fill="none"
              stroke="var(--color-hextech-gold)"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : (
            <motion.path
              data-testid="gold-curve-line"
              d={linePath}
              fill="none"
              stroke="var(--color-hextech-gold)"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: LINE_DRAW_DURATION_S, ease: 'easeInOut' }}
            />
          )}
          {spikePoints.map((point) => {
            const x = goldCurveX(point.timestamp, minTimestamp, maxTimestamp, plotWidth);
            const y = goldCurveY(point.totalGold, maxGold, plotHeight);
            const delta = spikeDelta(curve, point.timestamp);
            return (
              <rect
                key={`spike-${point.timestamp}`}
                data-testid="gold-curve-spike"
                x={-4}
                y={-4}
                width={8}
                height={8}
                transform={`translate(${x},${y}) rotate(45)`}
                fill="var(--color-blood-bright)"
                stroke="var(--color-abyss)"
                strokeWidth={1}
              >
                <title>{`Power spike: +${delta} de ouro aos ${formatMinuteTick(point.timestamp)} min`}</title>
              </rect>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
