'use client';

import type { ReactElement } from 'react';

import type { DashboardTeamfightDto } from '@/lib/api-types';

export interface TeamfightStripProps {
  teamfights: DashboardTeamfightDto[];
  gameDurationSeconds: number;
}

const STRIP_WIDTH = 600;
const STRIP_HEIGHT = 48;
const MARKER_SIZE = 6;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Escala um timestamp (ms) para uma posição X dentro de [0, width], usando
 * `durationMs` (duração total da partida em ms) como domínio. O resultado é
 * limitado a [0, width]; uma duração inválida (<= 0) colapsa em x=0 em vez
 * de dividir por zero.
 */
export function teamfightX(timestamp: number, durationMs: number, width: number): number {
  if (durationMs <= 0) {
    return 0;
  }
  const ratio = Math.max(0, Math.min(1, timestamp / durationMs));
  return round2(ratio * width);
}

/** Formata um timestamp em ms como relógio `mm:ss`: `754000` -> `"12:34"`. */
export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number): string => (value < 10 ? `0${value}` : `${value}`);
  return `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Faixa horizontal (timeline da partida): um losango por teamfight,
 * posicionado por `startTimestamp / (gameDurationSeconds * 1000)`, dourado
 * se `participated`, aço caso contrário, com `<title>` nativo mostrando a
 * contagem de abates e o instante em `mm:ss`. Sem teamfights, mostra um
 * estado vazio elegante em vez de uma faixa sem marcadores.
 */
export function TeamfightStrip({
  teamfights,
  gameDurationSeconds,
}: TeamfightStripProps): ReactElement {
  if (teamfights.length === 0) {
    return (
      <div data-testid="teamfight-strip-empty" className="text-sm text-steel">
        Nenhuma teamfight detectada
      </div>
    );
  }

  const durationMs = gameDurationSeconds * 1000;
  const midY = STRIP_HEIGHT / 2;

  return (
    <div data-testid="teamfight-strip">
      <svg
        viewBox={`0 0 ${STRIP_WIDTH} ${STRIP_HEIGHT}`}
        width="100%"
        height={STRIP_HEIGHT}
        role="img"
        aria-label="Linha do tempo de teamfights"
      >
        <line
          x1={0}
          y1={midY}
          x2={STRIP_WIDTH}
          y2={midY}
          stroke="var(--color-steel)"
          strokeOpacity={0.25}
          strokeWidth={2}
        />
        {teamfights.map((fight, index) => {
          const x = teamfightX(fight.startTimestamp, durationMs, STRIP_WIDTH);
          const color = fight.participated ? 'var(--color-hextech-gold)' : 'var(--color-steel)';
          return (
            <rect
              key={`${fight.startTimestamp}-${index}`}
              data-testid="teamfight-marker"
              data-participated={fight.participated}
              x={-MARKER_SIZE}
              y={-MARKER_SIZE}
              width={MARKER_SIZE * 2}
              height={MARKER_SIZE * 2}
              transform={`translate(${x},${midY}) rotate(45)`}
              fill={color}
              stroke="var(--color-abyss)"
              strokeWidth={1}
            >
              <title>{`${fight.kills} abates · ${formatClock(fight.startTimestamp)}`}</title>
            </rect>
          );
        })}
      </svg>
    </div>
  );
}
