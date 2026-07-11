import { average, coefficientOfVariation } from './profile-math.util';

export type PerformanceTrend =
  | 'subindo'
  | 'caindo'
  | 'estavel'
  | 'oscilando'
  | 'dados_insuficientes';

export interface TrendResult {
  classification: PerformanceTrend;
  delta: number; // recentAvg - previousAvg; 0 se dados_insuficientes
}

export const MIN_MATCHES_FOR_TREND = 6;
export const TREND_STABILITY_THRESHOLD = 5; // pontos de performanceScore (escala 0-100)
export const OSCILLATION_CV_THRESHOLD = 0.4;

export function analyzeTrend(
  performanceScoresChronological: number[],
): TrendResult {
  if (performanceScoresChronological.length < MIN_MATCHES_FOR_TREND) {
    return { classification: 'dados_insuficientes', delta: 0 };
  }

  const windowSize = Math.min(
    10,
    Math.floor(performanceScoresChronological.length / 2),
  );
  const recent = performanceScoresChronological.slice(-windowSize);
  const previous = performanceScoresChronological.slice(
    -windowSize * 2,
    -windowSize,
  );
  const delta = average(recent) - average(previous);

  if (
    coefficientOfVariation(performanceScoresChronological) >
    OSCILLATION_CV_THRESHOLD
  ) {
    return { classification: 'oscilando', delta };
  }
  if (Math.abs(delta) < TREND_STABILITY_THRESHOLD) {
    return { classification: 'estavel', delta };
  }
  return { classification: delta > 0 ? 'subindo' : 'caindo', delta };
}
