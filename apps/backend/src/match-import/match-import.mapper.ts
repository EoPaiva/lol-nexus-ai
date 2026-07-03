import { RiotMatchDto } from '../riot/riot-gateway.dto';

export function mapRiotMatch(
  dto: RiotMatchDto,
  resolveRiotAccountId: (puuid: string) => string | null,
): {
  match: {
    id: string;
    queueId: number;
    gameCreation: Date;
    gameDuration: number;
    gameVersion: string;
    rawData: RiotMatchDto;
  };
  participants: Array<{
    riotAccountId: string | null;
    puuid: string;
    championId: number;
    championName: string;
    teamId: number;
    lane: string;
    win: boolean;
    kills: number;
    deaths: number;
    assists: number;
    cs: number;
    goldEarned: number;
    visionScore: number;
    totalDamageToChampions: number;
  }>;
} {
  // Extract info object with explicit typed reads
  const info = dto.info;
  const queueId = info.queueId as number;
  const gameCreation = new Date(info.gameCreation as number);
  const gameDuration = info.gameDuration as number;
  const gameVersion = info.gameVersion as string;
  const participantsData = info.participants as Array<Record<string, unknown>>;

  const match = {
    id: dto.metadata.matchId,
    queueId,
    gameCreation,
    gameDuration,
    gameVersion,
    rawData: dto,
  };

  const participants = participantsData.map((p) => ({
    riotAccountId: resolveRiotAccountId(p.puuid as string),
    puuid: p.puuid as string,
    championId: p.championId as number,
    championName: p.championName as string,
    teamId: p.teamId as number,
    lane: p.individualPosition as string,
    win: p.win as boolean,
    kills: p.kills as number,
    deaths: p.deaths as number,
    assists: p.assists as number,
    cs: (p.totalMinionsKilled as number) + (p.neutralMinionsKilled as number),
    goldEarned: p.goldEarned as number,
    visionScore: p.visionScore as number,
    totalDamageToChampions: p.totalDamageDealtToChampions as number,
  }));

  return { match, participants };
}
