import { clamp } from './profile-math.util';

export const ESTIMATED_MMR_BASELINE = 1000;
export const ESTIMATED_MMR_MIN = 0;
export const ESTIMATED_MMR_MAX = 3000;

export interface EstimatedMmrInputs {
  avgPerformanceScore: number; // 0-100
  winratePct: number; // 0-100
  consistencyIndex: number | null; // 0-100, ou null se dados insuficientes
  trendDelta: number; // saida de analyzeTrend(...).delta
}

export function computeEstimatedMmr(inputs: EstimatedMmrInputs): number {
  const consistencyComponent = inputs.consistencyIndex ?? 50; // neutro se ainda nao ha dado suficiente

  const raw =
    ESTIMATED_MMR_BASELINE +
    (inputs.avgPerformanceScore - 50) * 8 +
    (inputs.winratePct - 50) * 6 +
    (consistencyComponent - 50) * 2 +
    inputs.trendDelta * 3;

  return clamp(raw, ESTIMATED_MMR_MIN, ESTIMATED_MMR_MAX);
}
