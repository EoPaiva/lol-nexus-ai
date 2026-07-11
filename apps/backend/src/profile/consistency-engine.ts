import { computeKda, computeCsPerMin, computeGoldPerMin, computeKillParticipation } from '../statistics/statistics-engine';
import { average, coefficientOfVariation, clamp } from './profile-math.util';
import type { MatchHistoryEntry } from './profile.types';

export const MIN_MATCHES_FOR_CONSISTENCY = 5;

export interface ConsistencyResult {
  hasEnoughData: boolean;
  index: number | null; // 0-100, null if hasEnoughData is false
}

export function computeConsistencyIndex(entries: MatchHistoryEntry[]): ConsistencyResult {
  if (entries.length < MIN_MATCHES_FOR_CONSISTENCY) {
    return { hasEnoughData: false, index: null };
  }

  const metricSeries: number[][] = [
    entries.map((e) => computeKda(e.kills, e.deaths, e.assists)),
    entries.map((e) => computeCsPerMin(e.cs, e.gameDuration)),
    entries.map((e) => computeGoldPerMin(e.goldEarned, e.gameDuration)),
    entries.map((e) => e.visionScore / (e.gameDuration / 60)),
    entries.map((e) => computeKillParticipation(e.kills, e.assists, e.teamKills)),
  ];

  const avgCv = average(metricSeries.map((series) => coefficientOfVariation(series)));
  return { hasEnoughData: true, index: clamp(100 - avgCv * 100, 0, 100) };
}
