import { computePerformanceScore } from './performance-score-engine';
import { computeConsistencyIndex, type ConsistencyResult } from './consistency-engine';
import { analyzeTrend, type TrendResult } from './trend-engine';
import { computeEstimatedMmr } from './estimated-mmr-engine';
import { average, computeWinrate } from './profile-math.util';
import { queueLabel } from './queue-labels';
import { computeKda, computeCsPerMin, computeGoldPerMin } from '../statistics/statistics-engine';
import type { MatchHistoryEntry } from './profile.types';

export const MIN_MATCHES_FOR_PROFILE = 5;
export const MIN_MATCHES_FOR_DIMENSION = 3;

export interface DimensionProfile {
  label: string;
  matchesPlayed: number;
  winratePct: number;
  avgKda: number;
  avgCsPerMin: number;
  avgGoldPerMin: number;
  avgVisionScore: number;
  estimatedMmr: number;
  consistency: ConsistencyResult;
  trend: TrendResult;
}

export interface PlayerProfileDto {
  hasEnoughData: boolean;
  global: DimensionProfile | null;
  byChampion: DimensionProfile[];
  byLane: DimensionProfile[];
  byQueue: DimensionProfile[];
}

export function buildPlayerProfile(entriesDesc: MatchHistoryEntry[]): PlayerProfileDto {
  if (entriesDesc.length < MIN_MATCHES_FOR_PROFILE) {
    return { hasEnoughData: false, global: null, byChampion: [], byLane: [], byQueue: [] };
  }

  const chronological = [...entriesDesc].reverse();

  const global = buildDimensionProfile('Global', chronological);
  const byChampion = groupAndBuild(
    chronological,
    (e) => e.championId,
    (_key, group) => group[0].championName,
  );
  // A Riot API retorna lane='' para ARAM/custom antigos, mas 'Invalid' para
  // participantes de Arena (queueId 1750) - confirmado via verificacao ao vivo
  // (Task 10) contra dados reais, nao coberto pelos fixtures sinteticos da Task 7.
  // Ambos os valores indicam "sem lane classica" e devem ficar fora do byLane.
  const byLane = groupAndBuild(
    chronological.filter((e) => e.lane !== '' && e.lane !== 'Invalid'),
    (e) => e.lane,
    (key) => key,
  );
  const byQueue = groupAndBuild(
    chronological,
    (e) => e.queueId,
    (key) => queueLabel(key),
  );

  return { hasEnoughData: true, global, byChampion, byLane, byQueue };
}

function buildDimensionProfile(label: string, entries: MatchHistoryEntry[]): DimensionProfile {
  const performanceScores = entries.map((e) => computePerformanceScore(e));
  const avgPerformanceScore = average(performanceScores);
  const winratePct = computeWinrate(entries);
  const consistency = computeConsistencyIndex(entries);
  const trend = analyzeTrend(performanceScores);
  const estimatedMmr = computeEstimatedMmr({
    avgPerformanceScore,
    winratePct,
    consistencyIndex: consistency.index,
    trendDelta: trend.delta,
  });

  return {
    label,
    matchesPlayed: entries.length,
    winratePct,
    avgKda: average(entries.map((e) => computeKda(e.kills, e.deaths, e.assists))),
    avgCsPerMin: average(entries.map((e) => computeCsPerMin(e.cs, e.gameDuration))),
    avgGoldPerMin: average(entries.map((e) => computeGoldPerMin(e.goldEarned, e.gameDuration))),
    avgVisionScore: average(entries.map((e) => e.visionScore)),
    estimatedMmr,
    consistency,
    trend,
  };
}

function groupAndBuild<K extends string | number>(
  entries: MatchHistoryEntry[],
  keyOf: (entry: MatchHistoryEntry) => K,
  labelOf: (key: K, group: MatchHistoryEntry[]) => string,
): DimensionProfile[] {
  const groups = new Map<K, MatchHistoryEntry[]>();
  for (const entry of entries) {
    const key = keyOf(entry);
    const group = groups.get(key) ?? [];
    group.push(entry);
    groups.set(key, group);
  }

  return Array.from(groups.entries())
    .filter(([, group]) => group.length >= MIN_MATCHES_FOR_DIMENSION)
    .map(([key, group]) => buildDimensionProfile(labelOf(key, group), group))
    .sort((a, b) => b.matchesPlayed - a.matchesPlayed);
}
