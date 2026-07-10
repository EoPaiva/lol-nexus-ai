export const COACH_ANALYSIS_BUTTON_PREFIX = 'coach-analysis';

export function buildCoachAnalysisCustomId(matchId: string, riotAccountId: string): string {
  return `${COACH_ANALYSIS_BUTTON_PREFIX}:${matchId}:${riotAccountId}`;
}

export function parseCoachAnalysisCustomId(
  customId: string,
): { matchId: string; riotAccountId: string } | null {
  const parts = customId.split(':');
  if (parts.length !== 3 || parts[0] !== COACH_ANALYSIS_BUTTON_PREFIX) {
    return null;
  }

  const [, matchId, riotAccountId] = parts;
  if (matchId === '' || riotAccountId === '') {
    return null;
  }

  return { matchId, riotAccountId };
}
