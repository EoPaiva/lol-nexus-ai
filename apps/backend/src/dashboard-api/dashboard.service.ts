import { Injectable, NotFoundException } from '@nestjs/common';
import { LoggerService } from '../logger/logger.service';
import { MatchParticipantRepository } from '../match-participants/match-participant.repository';
import { RiotAccountRepository } from '../riot-accounts/riot-account.repository';
import { RankedEntryRepository } from '../ranked-entries/ranked-entry.repository';
import { toMatchHistoryEntry } from '../profile/profile.mapper';
import { computeWinrate, average } from '../profile/profile-math.util';
import { computePerformanceScore } from '../profile/performance-score-engine';
import { computeConsistencyIndex } from '../profile/consistency-engine';
import { analyzeTrend } from '../profile/trend-engine';
import { PostGameReportService, extractRiotIdentity } from '../post-game-report/post-game-report.service';
import type { PostGameReportDto } from '../post-game-report/post-game-report.dto';
import type {
  DashboardAccountDto,
  DashboardPerformanceDto,
  DashboardRankedDto,
  DashboardSummaryDto,
} from './dashboard.dto';

@Injectable()
export class DashboardService {
  constructor(
    private readonly riotAccountRepository: RiotAccountRepository,
    private readonly matchParticipantRepository: MatchParticipantRepository,
    private readonly rankedEntryRepository: RankedEntryRepository,
    private readonly postGameReportService: PostGameReportService,
    private readonly logger: LoggerService,
  ) {}

  async getAccounts(): Promise<DashboardAccountDto[]> {
    const accounts = await this.riotAccountRepository.findAllActive();

    const accountDtos: DashboardAccountDto[] = [];

    for (const account of accounts) {
      let profileIconUrl: string | null = null;

      try {
        const historyRows = await this.matchParticipantRepository.findHistoryByRiotAccountId(account.id, 1);

        if (historyRows.length > 0) {
          const row = historyRows[0];
          const identity = extractRiotIdentity(row.match, row.puuid);
          profileIconUrl = identity.profileIconUrl;
        }
      } catch (error) {
        // Per brief: extraction failure → null, never breaks the list
        this.logger.warn('Falha ao extrair ícone de perfil da conta', 'DashboardService', { riotAccountId: account.id, error: error instanceof Error ? error.message : String(error) });
      }

      accountDtos.push({
        id: account.id,
        gameName: account.gameName,
        tagLine: account.tagLine,
        region: account.region,
        profileIconUrl,
      });
    }

    return accountDtos;
  }

  async getSummary(riotAccountId: string): Promise<DashboardSummaryDto> {
    const account = await this.riotAccountRepository.findActiveById(riotAccountId);
    if (!account) {
      throw new NotFoundException(`Conta Riot não encontrada: ${riotAccountId}`);
    }

    const historyRows = await this.matchParticipantRepository.findHistoryByRiotAccountId(riotAccountId, 200);
    const entries = historyRows.map(toMatchHistoryEntry);

    const matchesPlayed = entries.length;
    const winratePct = computeWinrate(entries);

    let performance: DashboardPerformanceDto | null = null;
    let lastMatch: PostGameReportDto | null = null;

    if (entries.length > 0) {
      // scores in chronological ascending order: reverse then map
      const scores = [...entries].reverse().map(computePerformanceScore);
      const avgScore = average(scores);
      const consistency = computeConsistencyIndex(entries);
      const trend = analyzeTrend(scores);

      performance = {
        avgScore,
        consistency,
        trend,
      };

      // lastMatch in try/catch: failure → null + warn, rest of summary survives
      try {
        lastMatch = await this.postGameReportService.buildReport(historyRows[0].matchId, riotAccountId);
      } catch (error) {
        this.logger.warn(
          'Falha ao gerar relatório da última partida',
          'DashboardService',
          { riotAccountId, error: error instanceof Error ? error.message : String(error) },
        );
      }
    }

    const ranked = await this.rankedEntryRepository.findByRiotAccountId(riotAccountId);

    const accountDto: DashboardAccountDto = {
      id: account.id,
      gameName: account.gameName,
      tagLine: account.tagLine,
      region: account.region,
      profileIconUrl: null, // summary doesn't include icon (per brief)
    };

    const rankedDtos: DashboardRankedDto[] = ranked.map((entry) => ({
      queueType: entry.queueType,
      tier: entry.tier,
      rank: entry.rank,
      leaguePoints: entry.leaguePoints,
      wins: entry.wins,
      losses: entry.losses,
    }));

    return {
      account: accountDto,
      matchesPlayed,
      winratePct,
      ranked: rankedDtos,
      performance,
      lastMatch,
    };
  }
}
