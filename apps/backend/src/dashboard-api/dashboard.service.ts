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
import { queueLabel } from '../profile/queue-labels';
import { computeKda, computeCsPerMin } from '../statistics/statistics-engine';
import { MatchRepository } from '../matches/match.repository';
import { MatchTimelineRepository } from '../match-timeline/match-timeline.repository';
import { CoachAdviceRepository } from '../coach-advice/coach-advice.repository';
import { extractParticipantStats } from '../analysis-engines/raw-participant.extractor';
import { extractTeamObjectives } from '../analysis-engines/raw-participant.extractor';
import { extractFrames, participantIdForPuuid } from '../analysis-engines/raw-timeline.extractor';
import { buildGoldCurve } from '../analysis-engines/gold-engine';
import { buildCsCurve } from '../analysis-engines/farm-engine';
import { computeDamageDistribution } from '../analysis-engines/damage-engine';
import { detectTeamfights } from '../analysis-engines/teamfight-engine';
import { summarizeTeamObjectives, hasSoul } from '../analysis-engines/objective-engine';
import type { RiotMatchDto } from '../riot/riot-gateway.dto';
import type { RiotMatchTimelineDto } from '../riot/riot-gateway.dto';
import type { TimelineEvent, TimelineParticipantFrame } from '../analysis-engines/raw-match.types';
import type { PostGameReportDto } from '../post-game-report/post-game-report.dto';
import type {
  DashboardAccountDto,
  DashboardMatchDetailDto,
  DashboardMatchesPageDto,
  DashboardMatchItemDto,
  DashboardPerformanceDto,
  DashboardRankedDto,
  DashboardSummaryDto,
  DashboardTimelineDto,
  MatchesFilter,
} from './dashboard.dto';

@Injectable()
export class DashboardService {
  constructor(
    private readonly riotAccountRepository: RiotAccountRepository,
    private readonly matchParticipantRepository: MatchParticipantRepository,
    private readonly rankedEntryRepository: RankedEntryRepository,
    private readonly postGameReportService: PostGameReportService,
    private readonly matchRepository: MatchRepository,
    private readonly matchTimelineRepository: MatchTimelineRepository,
    private readonly coachAdviceRepository: CoachAdviceRepository,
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

  async getMatches(riotAccountId: string, filter: MatchesFilter): Promise<DashboardMatchesPageDto> {
    const account = await this.riotAccountRepository.findActiveById(riotAccountId);
    if (!account) {
      throw new NotFoundException(`Conta Riot não encontrada: ${riotAccountId}`);
    }

    const historyRows = await this.matchParticipantRepository.findHistoryByRiotAccountId(riotAccountId, 200);
    const entries = historyRows.map(toMatchHistoryEntry);

    // Apply filters in memory
    let filtered = entries;

    if (filter.queueId !== undefined) {
      filtered = filtered.filter((e) => e.queueId === filter.queueId);
    }

    if (filter.result !== undefined) {
      const expectedWin = filter.result === 'win';
      filtered = filtered.filter((e) => e.win === expectedWin);
    }

    if (filter.champion !== undefined) {
      const championPrefix = filter.champion.toLowerCase();
      filtered = filtered.filter((e) => e.championName.toLowerCase().startsWith(championPrefix));
    }

    const total = filtered.length;
    const start = (filter.page - 1) * filter.pageSize;
    const end = start + filter.pageSize;
    const paged = filtered.slice(start, end);

    const items: DashboardMatchItemDto[] = paged.map((entry) => ({
      matchId: entry.matchId,
      championId: entry.championId,
      championName: entry.championName,
      lane: entry.lane,
      win: entry.win,
      kills: entry.kills,
      deaths: entry.deaths,
      assists: entry.assists,
      kda: computeKda(entry.kills, entry.deaths, entry.assists),
      csPerMin: computeCsPerMin(entry.cs, entry.gameDuration),
      queueId: entry.queueId,
      queueLabel: queueLabel(entry.queueId),
      gameCreation: entry.gameCreation.toISOString(),
      gameDurationSeconds: entry.gameDuration,
    }));

    return {
      items,
      total,
      page: filter.page,
      pageSize: filter.pageSize,
    };
  }

  async getMatchDetail(matchId: string, riotAccountId: string): Promise<DashboardMatchDetailDto> {
    // Check for match existence BEFORE calling buildReport to provide clear 404
    const match = await this.matchRepository.findById(matchId);
    if (!match) {
      throw new NotFoundException(`Partida não encontrada: ${matchId}`);
    }

    // Check for participant in match BEFORE calling buildReport
    const participants = await this.matchParticipantRepository.findByMatchId(matchId);
    const playerParticipant = participants.find((p) => p.riotAccountId === riotAccountId);
    if (!playerParticipant) {
      throw new NotFoundException(`Participante não encontrado na partida: ${riotAccountId}`);
    }

    // Now build report with guaranteed valid match and participant
    const report = await this.postGameReportService.buildReport(matchId, riotAccountId);

    const puuid = playerParticipant.puuid;
    const teamId = playerParticipant.teamId;

    // Compose timeline
    let timeline: DashboardTimelineDto | null = null;
    const matchTimeline = await this.matchTimelineRepository.findByMatchId(matchId);

    if (matchTimeline) {
      try {
        const rawMatch = match.rawData as unknown as RiotMatchDto;
        const rawTl = matchTimeline.rawData as unknown as RiotMatchTimelineDto;

        const frames = extractFrames(rawTl);
        const pid = participantIdForPuuid(rawTl, puuid);

        const timestamps = frames.map((f) => f.timestamp);
        const playerFrames = frames
          .map((f) => f.participantFrames.find((pf) => pf.participantId === pid))
          .filter((pf): pf is TimelineParticipantFrame => pf !== undefined);

        const goldCurve = buildGoldCurve(playerFrames, timestamps);
        const csCurve = buildCsCurve(playerFrames, timestamps);

        const stats = extractParticipantStats(rawMatch, puuid);
        const damageDistribution = computeDamageDistribution(stats);

        const kills = frames
          .flatMap((f) => f.events)
          .filter((e): e is Extract<TimelineEvent, { type: 'CHAMPION_KILL' }> => e.type === 'CHAMPION_KILL');

        const pidToTeam = new Map(
          (rawTl.metadata as unknown as { participants: string[] }).participants.map((p, i) => {
            const participants = (rawMatch.info as unknown as { participants: Array<{ puuid: string; teamId: number }> })
              .participants;
            const part = participants.find((rp) => rp.puuid === p);
            return [i + 1, (part?.teamId) ?? 0] as const;
          }),
        );

        const teamfights = detectTeamfights(kills, pidToTeam).map((f) => ({
          startTimestamp: f.startTimestamp,
          endTimestamp: f.endTimestamp,
          kills: f.kills,
          participated: f.participantIds.has(pid),
          killsByTeam: f.killsByTeam,
        }));

        const obj = extractTeamObjectives(rawMatch, teamId);
        const objectives = { ...summarizeTeamObjectives(obj), soul: hasSoul(obj) };

        timeline = {
          goldCurve,
          csCurve,
          damageDistribution,
          teamfights,
          objectives,
        };
      } catch (error) {
        this.logger.warn('Falha ao compor timeline', 'DashboardService', {
          matchId,
          riotAccountId,
          error: error instanceof Error ? error.message : String(error),
        });
        timeline = null;
      }
    }

    // Fetch coach analysis
    let coachAnalysis: {
      summary: string;
      mistakes: string[];
      strengths: string[];
      nextSteps: string[];
    } | null = null;
    const coachAdvice = await this.coachAdviceRepository.findByMatchAndAccount(matchId, riotAccountId);
    if (coachAdvice) {
      const analysis = coachAdvice.analysis as unknown as
        | {
            mistakes?: string[];
            strengths?: string[];
            nextSteps?: string[];
          }
        | undefined;

      coachAnalysis = {
        summary: coachAdvice.summary,
        mistakes: analysis?.mistakes ?? [],
        strengths: analysis?.strengths ?? [],
        nextSteps: analysis?.nextSteps ?? [],
      };
    }

    return {
      report,
      gameCreation: match.gameCreation.toISOString(),
      gameDurationSeconds: match.gameDuration,
      queueLabel: queueLabel(match.queueId),
      timeline,
      coachAnalysis,
    };
  }
}
