import type { RawParticipantStats } from './raw-match.types';

export interface DamageDistribution {
  physical: number;
  magic: number;
  true: number;
}

export function computeDamageDistribution(stats: RawParticipantStats): DamageDistribution {
  const total = stats.totalDamageDealtToChampions;
  if (total === 0) {
    return { physical: 0, magic: 0, true: 0 };
  }
  return {
    physical: stats.physicalDamageDealtToChampions / total,
    magic: stats.magicDamageDealtToChampions / total,
    true: stats.trueDamageDealtToChampions / total,
  };
}

export function computeDamagePerMin(totalDamageDealtToChampions: number, gameDurationSeconds: number): number {
  return totalDamageDealtToChampions / (gameDurationSeconds / 60);
}

export function computeMitigationRatio(damageSelfMitigated: number, totalDamageTaken: number): number {
  const total = damageSelfMitigated + totalDamageTaken;
  if (total === 0) {
    return 0;
  }
  return damageSelfMitigated / total;
}

export function computeObjectiveDamageShare(participantDamageToObjectives: number, teamTotalDamageToObjectives: number): number {
  if (teamTotalDamageToObjectives === 0) {
    return 0;
  }
  return participantDamageToObjectives / teamTotalDamageToObjectives;
}
