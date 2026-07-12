import type { Prisma } from '@prisma/client';
import type { MatchHistoryEntry } from './profile.types';

type HistoryRow = Prisma.MatchParticipantGetPayload<{
  include: { match: { include: { participants: true } } };
}>;

export function toMatchHistoryEntry(row: HistoryRow): MatchHistoryEntry {
  const teamKills = row.match.participants
    .filter((p) => p.teamId === row.teamId)
    .reduce((sum, p) => sum + p.kills, 0);

  return {
    matchId: row.matchId,
    queueId: row.match.queueId,
    gameDuration: row.match.gameDuration,
    gameCreation: row.match.gameCreation,
    championId: row.championId,
    championName: row.championName,
    lane: row.lane,
    win: row.win,
    kills: row.kills,
    deaths: row.deaths,
    assists: row.assists,
    cs: row.cs,
    goldEarned: row.goldEarned,
    visionScore: row.visionScore,
    teamKills,
  };
}
