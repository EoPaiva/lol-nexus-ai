import {
  computeKda,
  computeCsPerMin,
  computeGoldPerMin,
  computeKillParticipation,
} from '../statistics/statistics-engine';
import type { MatchHistoryEntry } from './profile.types';

export function computePerformanceScore(entry: MatchHistoryEntry): number {
  const kda = computeKda(entry.kills, entry.deaths, entry.assists);
  const csPerMin = computeCsPerMin(entry.cs, entry.gameDuration);
  const goldPerMin = computeGoldPerMin(entry.goldEarned, entry.gameDuration);
  const visionPerMin = entry.visionScore / (entry.gameDuration / 60);
  const kp = computeKillParticipation(entry.kills, entry.assists, entry.teamKills);

  const kdaScore = Math.min(100, kda * 20);
  const csScore = Math.min(100, (csPerMin / 10) * 100);
  const goldScore = Math.min(100, (goldPerMin / 500) * 100);
  const visionScoreNorm = Math.min(100, (visionPerMin / 2) * 100);
  const kpScore = Math.min(100, kp * 100); // KP pode nominalmente passar de 100% (assists > teamKills em casos raros) — sempre clampado

  return kdaScore * 0.3 + csScore * 0.2 + goldScore * 0.2 + visionScoreNorm * 0.15 + kpScore * 0.15;
}
