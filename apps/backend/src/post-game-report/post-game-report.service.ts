import { Injectable } from '@nestjs/common';
import type { Match } from '@prisma/client';
import { MatchParticipantRepository } from '../match-participants/match-participant.repository';
import { MatchRepository } from '../matches/match.repository';
import {
  computeKda,
  computeCsPerMin,
  computeGoldPerMin,
  computeKillParticipation,
} from '../statistics/statistics-engine';
import { HistoricalComparisonService } from '../statistics/historical-comparison.service';
import { PostGameReportDto } from './post-game-report.dto';

interface RiotIdentity {
  summonerName: string;
  profileIconUrl: string;
  largestKillingSpree: number;
}

export function extractRiotIdentity(match: Match, puuid: string): RiotIdentity {
  const rawMatch = match.rawData as unknown as { info: { participants: Array<Record<string, unknown>> } };
  const participant = rawMatch.info.participants.find((p) => p.puuid === puuid);
  if (!participant) {
    throw new Error(`Participant with puuid ${puuid} not found in raw match data`);
  }

  const gameName = (participant.riotIdGameName as string | undefined) ?? '';
  const tagLine = (participant.riotIdTagline as string | undefined) ?? '';
  const profileIconId = (participant.profileIcon as number | undefined) ?? 0;
  const largestKillingSpree = (participant.largestKillingSpree as number | undefined) ?? 0;

  // Data Dragon usa versoes no formato major.minor.1 (ex.: "14.13.1"), diferente do
  // gameVersion de 4 segmentos que a Riot retorna pra partida (ex.: "14.13.586.1234").
  const [major, minor] = match.gameVersion.split('.');
  const ddragonVersion = `${major}.${minor}.1`;

  return {
    summonerName: tagLine !== '' ? `${gameName}#${tagLine}` : gameName,
    profileIconUrl: `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/profileicon/${profileIconId}.png`,
    largestKillingSpree,
  };
}

@Injectable()
export class PostGameReportService {
  constructor(
    private readonly matchRepository: MatchRepository,
    private readonly matchParticipants: MatchParticipantRepository,
    private readonly historicalComparison: HistoricalComparisonService,
  ) {}

  async buildReport(matchId: string, riotAccountId: string): Promise<PostGameReportDto> {
    const match = await this.matchRepository.findById(matchId);
    if (!match) {
      throw new Error(`Match not found: ${matchId}`);
    }

    const participants = await this.matchParticipants.findByMatchId(matchId);
    const self = participants.find((p) => p.riotAccountId === riotAccountId);
    if (!self) {
      throw new Error(`Participant not found for riotAccountId ${riotAccountId} in match ${matchId}`);
    }

    const teamKills = participants
      .filter((p) => p.teamId === self.teamId)
      .reduce((sum, p) => sum + p.kills, 0);

    const kda = computeKda(self.kills, self.deaths, self.assists);
    const csPerMin = computeCsPerMin(self.cs, match.gameDuration);
    const goldPerMin = computeGoldPerMin(self.goldEarned, match.gameDuration);
    const killParticipation = computeKillParticipation(self.kills, self.assists, teamKills);

    const comparison = await this.historicalComparison.compare(riotAccountId, matchId, {
      kda,
      csPerMin,
      goldPerMin,
      visionScore: self.visionScore,
    });

    const identity = extractRiotIdentity(match, self.puuid);

    return {
      matchId,
      win: self.win,
      championName: self.championName,
      summonerName: identity.summonerName,
      profileIconUrl: identity.profileIconUrl,
      kills: self.kills,
      deaths: self.deaths,
      assists: self.assists,
      kda,
      csPerMin,
      goldPerMin,
      visionScore: self.visionScore,
      killParticipation,
      largestKillingSpree: identity.largestKillingSpree,
      comparison,
    };
  }
}
