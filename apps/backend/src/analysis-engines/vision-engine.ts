import { TimelineEvent } from './raw-match.types';

export function computeWardEfficiency(wardsPlaced: number, wardsKilled: number): number {
  return wardsPlaced === 0 ? 0 : wardsKilled / wardsPlaced;
}

export function computeVisionScorePerMin(visionScore: number, gameDurationSeconds: number): number {
  return visionScore / (gameDurationSeconds / 60);
}

export function countWardEvents(
  events: TimelineEvent[],
  participantId: number,
): { placed: number; killed: number; controlWardsPlaced: number } {
  const result = { placed: 0, killed: 0, controlWardsPlaced: 0 };

  for (const event of events) {
    if (event.type === 'WARD_PLACED' && event.creatorId === participantId) {
      result.placed += 1;
      if (event.wardType === 'CONTROL_WARD') {
        result.controlWardsPlaced += 1;
      }
    } else if (event.type === 'WARD_KILL' && event.killerId === participantId) {
      result.killed += 1;
    }
  }

  return result;
}
