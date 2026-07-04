import { Injectable } from '@nestjs/common';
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

    return {
      matchId,
      win: self.win,
      championName: self.championName,
      kills: self.kills,
      deaths: self.deaths,
      assists: self.assists,
      kda,
      csPerMin,
      goldPerMin,
      visionScore: self.visionScore,
      killParticipation,
      comparison,
    };
  }
}
