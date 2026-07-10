import { TimelineParticipantFrame } from './raw-match.types';

export interface GoldCurvePoint {
  timestamp: number;
  totalGold: number;
  xp: number;
  level: number;
}

export const POWER_SPIKE_GOLD_DELTA_THRESHOLD = 1500;

export function buildGoldCurve(
  frames: TimelineParticipantFrame[],
  timestamps: number[],
): GoldCurvePoint[] {
  return frames.map((frame, index) => ({
    timestamp: timestamps[index],
    totalGold: frame.totalGold,
    xp: frame.xp,
    level: frame.level,
  }));
}

export function computeGoldDiffAtMinute(
  selfCurve: GoldCurvePoint[],
  opponentCurve: GoldCurvePoint[],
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

  return selfPoint.totalGold - opponentPoint.totalGold;
}

export function detectPowerSpikes(curve: GoldCurvePoint[]): number[] {
  const spikes: number[] = [];

  for (let i = 1; i < curve.length; i++) {
    const previous = curve[i - 1];
    const current = curve[i];
    const goldDelta = current.totalGold - previous.totalGold;

    if (goldDelta >= POWER_SPIKE_GOLD_DELTA_THRESHOLD) {
      spikes.push(current.timestamp);
    }
  }

  return spikes;
}
