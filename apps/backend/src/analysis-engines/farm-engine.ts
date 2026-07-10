import { TimelineParticipantFrame } from './raw-match.types';

// Re-export computeCsPerMin from StatisticsEngine for convenience
export { computeCsPerMin } from '../statistics/statistics-engine';

export function computeLaneJungleSplit(
  totalMinionsKilled: number,
  neutralMinionsKilled: number,
): { laneCs: number; jungleCs: number; jungleShare: number } {
  const laneCs = totalMinionsKilled;
  const jungleCs = neutralMinionsKilled;
  const total = laneCs + jungleCs;
  const jungleShare = total === 0 ? 0 : jungleCs / total;

  return { laneCs, jungleCs, jungleShare };
}

export function buildCsCurve(
  frames: TimelineParticipantFrame[],
  timestamps: number[],
): Array<{ timestamp: number; cs: number }> {
  return frames.map((frame, index) => ({
    timestamp: timestamps[index],
    cs: frame.minionsKilled + frame.jungleMinionsKilled,
  }));
}

export function computeCsDiffAtMinute(
  selfCurve: Array<{ timestamp: number; cs: number }>,
  opponentCurve: Array<{ timestamp: number; cs: number }>,
  minuteMs: number,
): number | null {
  // Find the point with the largest timestamp that is <= minuteMs in self curve
  const selfPoint = selfCurve
    .filter((point) => point.timestamp <= minuteMs)
    .sort((a, b) => b.timestamp - a.timestamp)[0];

  // Find the point with the largest timestamp that is <= minuteMs in opponent curve
  const opponentPoint = opponentCurve
    .filter((point) => point.timestamp <= minuteMs)
    .sort((a, b) => b.timestamp - a.timestamp)[0];

  // Both must have a valid point
  if (!selfPoint || !opponentPoint) {
    return null;
  }

  return selfPoint.cs - opponentPoint.cs;
}
