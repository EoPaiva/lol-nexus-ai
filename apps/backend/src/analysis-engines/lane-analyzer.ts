import { RawParticipantStats, TimelineFrame } from './raw-match.types';
import { GoldCurvePoint } from './gold-engine';

export const EARLY_GAME_CUTOFF_MS = 14 * 60_000;
export const MID_GAME_CUTOFF_MS = 25 * 60_000;

/**
 * Finds the lane opponent for a given participant.
 * Returns a participant from the opposing team with the same teamPosition.
 * Returns null if teamPosition is empty (ARAM/custom) or no opponent found.
 */
export function findLaneOpponent(
  participants: RawParticipantStats[],
  self: RawParticipantStats,
): RawParticipantStats | null {
  // ARAM or custom game without lane positions
  if (self.teamPosition === '') {
    return null;
  }

  // Find first opponent with same teamPosition but different teamId
  const opponent = participants.find(
    (p) => p.teamPosition === self.teamPosition && p.teamId !== self.teamId,
  );

  return opponent ?? null;
}

/**
 * Splits timeline frames into early, mid, and late game phases.
 * Frame boundaries:
 * - early: timestamp < EARLY_GAME_CUTOFF_MS (14 min)
 * - mid: EARLY_GAME_CUTOFF_MS <= timestamp < MID_GAME_CUTOFF_MS (25 min)
 * - late: timestamp >= MID_GAME_CUTOFF_MS
 */
export function splitGamePhases(frames: TimelineFrame[]): {
  early: TimelineFrame[];
  mid: TimelineFrame[];
  late: TimelineFrame[];
} {
  const early: TimelineFrame[] = [];
  const mid: TimelineFrame[] = [];
  const late: TimelineFrame[] = [];

  for (const frame of frames) {
    if (frame.timestamp < EARLY_GAME_CUTOFF_MS) {
      early.push(frame);
    } else if (frame.timestamp < MID_GAME_CUTOFF_MS) {
      mid.push(frame);
    } else {
      late.push(frame);
    }
  }

  return { early, mid, late };
}

/**
 * Computes average lane pressure (gold and XP differences) between self and opponent.
 * Pressure is calculated as the average difference frame-by-frame across both curves.
 * Returns { averageGoldDiff: 0, averageXpDiff: 0 } if curves are empty.
 */
export function computeLanePressure(
  selfCurve: GoldCurvePoint[],
  opponentCurve: GoldCurvePoint[],
): { averageGoldDiff: number; averageXpDiff: number } {
  if (selfCurve.length === 0) {
    return { averageGoldDiff: 0, averageXpDiff: 0 };
  }

  let totalGoldDiff = 0;
  let totalXpDiff = 0;

  for (let i = 0; i < selfCurve.length; i++) {
    const selfPoint = selfCurve[i];
    const opponentPoint = opponentCurve[i];

    totalGoldDiff += selfPoint.totalGold - opponentPoint.totalGold;
    totalXpDiff += selfPoint.xp - opponentPoint.xp;
  }

  return {
    averageGoldDiff: totalGoldDiff / selfCurve.length,
    averageXpDiff: totalXpDiff / selfCurve.length,
  };
}
