export function computeKda(kills: number, deaths: number, assists: number): number {
  return (kills + assists) / Math.max(deaths, 1);
}

export function computeCsPerMin(cs: number, gameDurationSeconds: number): number {
  return cs / (gameDurationSeconds / 60);
}

export function computeGoldPerMin(goldEarned: number, gameDurationSeconds: number): number {
  return goldEarned / (gameDurationSeconds / 60);
}

export function computeKillParticipation(kills: number, assists: number, teamKills: number): number {
  return teamKills === 0 ? 0 : (kills + assists) / teamKills;
}

export type Trend = 'up' | 'down' | 'stable';

export function computeTrend(current: number, average: number): Trend {
  if (average === 0) return current === 0 ? 'stable' : 'up';
  const deltaRatio = (current - average) / average;
  if (deltaRatio > 0.05) return 'up';
  if (deltaRatio < -0.05) return 'down';
  return 'stable';
}
