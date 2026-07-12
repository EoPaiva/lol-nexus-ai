import { NotFoundException } from '@nestjs/common';
import type { RiotAccount, RankedEntry } from '@prisma/client';
import { DashboardService } from './dashboard.service';
import type { RiotAccountRepository } from '../riot-accounts/riot-account.repository';
import type { MatchParticipantRepository } from '../match-participants/match-participant.repository';
import type { RankedEntryRepository } from '../ranked-entries/ranked-entry.repository';
import type { PostGameReportService } from '../post-game-report/post-game-report.service';
import type { PostGameReportDto } from '../post-game-report/post-game-report.dto';
import type { LoggerService } from '../logger/logger.service';
import type { MatchRepository } from '../matches/match.repository';
import type { MatchTimelineRepository } from '../match-timeline/match-timeline.repository';
import type { CoachAdviceRepository } from '../coach-advice/coach-advice.repository';

describe('DashboardService', () => {
  const makeRiotAccountRepository = (
    findAllActive?: jest.Mock,
    findActiveById?: jest.Mock,
  ): RiotAccountRepository =>
    ({
      findAllActive: findAllActive ?? jest.fn(),
      findActiveById: findActiveById ?? jest.fn(),
    }) as unknown as RiotAccountRepository;

  const makeMatchParticipantRepository = (
    findHistoryByRiotAccountId?: jest.Mock,
    findByMatchId?: jest.Mock,
  ): MatchParticipantRepository =>
    ({
      findHistoryByRiotAccountId: findHistoryByRiotAccountId ?? jest.fn(),
      findByMatchId: findByMatchId ?? jest.fn(),
    }) as unknown as MatchParticipantRepository;

  const makeRankedEntryRepository = (
    findByRiotAccountId?: jest.Mock,
  ): RankedEntryRepository =>
    ({
      findByRiotAccountId: findByRiotAccountId ?? jest.fn(),
    }) as unknown as RankedEntryRepository;

  const makePostGameReportService = (
    buildReport?: jest.Mock,
  ): PostGameReportService =>
    ({
      buildReport: buildReport ?? jest.fn(),
    }) as unknown as PostGameReportService;

  const makeLoggerService = (
    warn?: jest.Mock,
  ): LoggerService =>
    ({
      warn: warn ?? jest.fn(),
    }) as unknown as LoggerService;

  const makeMatchRepository = (
    findById?: jest.Mock,
  ): MatchRepository =>
    ({
      findById: findById ?? jest.fn(),
    }) as unknown as MatchRepository;

  const makeMatchTimelineRepository = (
    findByMatchId?: jest.Mock,
  ): MatchTimelineRepository =>
    ({
      findByMatchId: findByMatchId ?? jest.fn(),
    }) as unknown as MatchTimelineRepository;

  const makeCoachAdviceRepository = (
    findByMatchAndAccount?: jest.Mock,
  ): CoachAdviceRepository =>
    ({
      findByMatchAndAccount: findByMatchAndAccount ?? jest.fn(),
    }) as unknown as CoachAdviceRepository;

  describe('getAccounts', () => {
    it('retorna lista de contas ativas com profile icons extraidos', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc1',
        userId: 'user1',
        puuid: 'puuid1',
        gameName: 'PlayerOne',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const mockMatch = {
        id: 'match1',
        gameVersion: '14.13.1234567',
        rawData: {
          info: {
            participants: [
              {
                puuid: 'puuid1',
                riotIdGameName: 'PlayerOne',
                riotIdTagline: 'NA1',
                profileIcon: 123,
              },
            ],
          },
        },
      };

      const mockHistoryRow = {
        matchId: 'match1',
        puuid: 'puuid1',
        riotAccountId: 'acc1',
        match: mockMatch,
      };

      const findAllActive = jest.fn().mockResolvedValue([mockAccount]);
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue([mockHistoryRow]);

      const service = new DashboardService(
        makeRiotAccountRepository(findAllActive),
        makeMatchParticipantRepository(findHistoryByRiotAccountId),
        makeRankedEntryRepository(),
        makePostGameReportService(),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      const result = await service.getAccounts();

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('acc1');
      expect(result[0].gameName).toBe('PlayerOne');
      expect(result[0].tagLine).toBe('NA1');
      expect(result[0].profileIconUrl).toContain('ddragon.leagueoflegends.com');
    });

    it('retorna profile icon null se conta nao tem historico', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc2',
        userId: 'user2',
        puuid: 'puuid2',
        gameName: 'PlayerTwo',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const findAllActive = jest.fn().mockResolvedValue([mockAccount]);
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue([]);

      const service = new DashboardService(
        makeRiotAccountRepository(findAllActive),
        makeMatchParticipantRepository(findHistoryByRiotAccountId),
        makeRankedEntryRepository(),
        makePostGameReportService(),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      const result = await service.getAccounts();

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('acc2');
      expect(result[0].profileIconUrl).toBeNull();
    });

    it('retorna profile icon null se extracao falhar, sem quebrar lista', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc3',
        userId: 'user3',
        puuid: 'puuid3',
        gameName: 'PlayerThree',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const mockMatch = {
        id: 'match3',
        gameVersion: '14.13.1234567',
        rawData: {
          info: {
            participants: [],
          },
        },
      };

      const mockHistoryRow = {
        matchId: 'match3',
        puuid: 'puuid3',
        riotAccountId: 'acc3',
        match: mockMatch,
      };

      const findAllActive = jest.fn().mockResolvedValue([mockAccount]);
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue([mockHistoryRow]);
      const warn = jest.fn();

      const service = new DashboardService(
        makeRiotAccountRepository(findAllActive),
        makeMatchParticipantRepository(findHistoryByRiotAccountId),
        makeRankedEntryRepository(),
        makePostGameReportService(),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(warn),
      );

      const result = await service.getAccounts();

      expect(result).toHaveLength(1);
      expect(result[0].profileIconUrl).toBeNull();
      expect(warn).toHaveBeenCalled();
    });
  });

  describe('getSummary', () => {
    it('lanca NotFoundException se conta inexistente', async () => {
      const findActiveById = jest.fn().mockResolvedValue(null);

      const service = new DashboardService(
        makeRiotAccountRepository(undefined, findActiveById),
        makeMatchParticipantRepository(),
        makeRankedEntryRepository(),
        makePostGameReportService(),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      await expect(service.getSummary('nonexistent')).rejects.toThrow(NotFoundException);
    });

    it('retorna summary com 0 partidas, performance null, lastMatch null', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc4',
        userId: 'user4',
        puuid: 'puuid4',
        gameName: 'PlayerFour',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const findActiveById = jest.fn().mockResolvedValue(mockAccount);
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue([]);
      const findByRiotAccountId = jest.fn().mockResolvedValue([]);

      const service = new DashboardService(
        makeRiotAccountRepository(undefined, findActiveById),
        makeMatchParticipantRepository(findHistoryByRiotAccountId),
        makeRankedEntryRepository(findByRiotAccountId),
        makePostGameReportService(),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      const result = await service.getSummary('acc4');

      expect(result.matchesPlayed).toBe(0);
      expect(result.winratePct).toBe(0);
      expect(result.performance).toBeNull();
      expect(result.lastMatch).toBeNull();
    });

    it('retorna summary com historico: winrate e matchesPlayed exatos', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc5',
        userId: 'user5',
        puuid: 'puuid5',
        gameName: 'PlayerFive',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const mockMatch1 = {
        id: 'match1',
        queueId: 420,
        gameCreation: new Date('2024-01-01'),
        gameDuration: 1800,
        gameVersion: '14.13.1234567',
        participants: [
          {
            matchId: 'match1',
            puuid: 'puuid5',
            riotAccountId: 'acc5',
            championId: 1,
            championName: 'Annie',
            teamId: 100,
            lane: 'MIDDLE',
            win: true,
            kills: 5,
            deaths: 2,
            assists: 10,
            cs: 300,
            goldEarned: 15000,
            visionScore: 20,
          },
        ],
      };

      const mockMatch2 = {
        id: 'match2',
        queueId: 420,
        gameCreation: new Date('2024-01-02'),
        gameDuration: 1800,
        gameVersion: '14.13.1234567',
        participants: [
          {
            matchId: 'match2',
            puuid: 'puuid5',
            riotAccountId: 'acc5',
            championId: 1,
            championName: 'Annie',
            teamId: 100,
            lane: 'MIDDLE',
            win: false,
            kills: 3,
            deaths: 5,
            assists: 8,
            cs: 250,
            goldEarned: 12000,
            visionScore: 15,
          },
        ],
      };

      const historyRows = [
        {
          id: 'part1',
          matchId: 'match2',
          puuid: 'puuid5',
          riotAccountId: 'acc5',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: false,
          kills: 3,
          deaths: 5,
          assists: 8,
          cs: 250,
          goldEarned: 12000,
          visionScore: 15,
          totalDamageToChampions: 50000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: mockMatch2,
        },
        {
          id: 'part2',
          matchId: 'match1',
          puuid: 'puuid5',
          riotAccountId: 'acc5',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: true,
          kills: 5,
          deaths: 2,
          assists: 10,
          cs: 300,
          goldEarned: 15000,
          visionScore: 20,
          totalDamageToChampions: 60000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: mockMatch1,
        },
      ];

      const findActiveById = jest.fn().mockResolvedValue(mockAccount);
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue(historyRows);
      const findByRiotAccountId = jest.fn().mockResolvedValue([]);
      const buildReport = jest.fn().mockResolvedValue({
        matchId: 'match2',
        win: false,
        championName: 'Annie',
        summonerName: 'PlayerFive#NA1',
        profileIconUrl: 'http://example.com/icon.png',
        kills: 3,
        deaths: 5,
        assists: 8,
        kda: 2.2,
        csPerMin: 8.33,
        goldPerMin: 400,
        visionScore: 15,
        killParticipation: 0.5,
        largestKillingSpree: 3,
        comparison: null,
      });

      const service = new DashboardService(
        makeRiotAccountRepository(undefined, findActiveById),
        makeMatchParticipantRepository(findHistoryByRiotAccountId),
        makeRankedEntryRepository(findByRiotAccountId),
        makePostGameReportService(buildReport),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      const result = await service.getSummary('acc5');

      expect(result.matchesPlayed).toBe(2);
      expect(result.winratePct).toBe(50);
    });

    it('retorna performance presente com historico >= 5 entries', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc6',
        userId: 'user6',
        puuid: 'puuid6',
        gameName: 'PlayerSix',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const historyRows = Array.from({ length: 6 }, (_, i) => ({
        id: `part${i}`,
        matchId: `match${i}`,
        puuid: 'puuid6',
        riotAccountId: 'acc6',
        championId: 1,
        championName: 'Annie',
        teamId: 100,
        lane: 'MIDDLE',
        win: true,
        kills: 5 + i,
        deaths: 2,
        assists: 10,
        cs: 300 + i * 10,
        goldEarned: 15000 + i * 500,
        visionScore: 20 + i,
        totalDamageToChampions: 60000,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
        match: {
          id: `match${i}`,
          queueId: 420,
          gameCreation: new Date(Date.now() - (5 - i) * 3600000),
          gameDuration: 1800,
          gameVersion: '14.13.1234567',
          rawData: {},
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          participants: [
            {
              matchId: `match${i}`,
              id: `part${i}`,
              puuid: 'puuid6',
              riotAccountId: 'acc6',
              championId: 1,
              championName: 'Annie',
              teamId: 100,
              lane: 'MIDDLE',
              win: true,
              kills: 5 + i,
              deaths: 2,
              assists: 10,
              cs: 300 + i * 10,
              goldEarned: 15000 + i * 500,
              visionScore: 20 + i,
              totalDamageToChampions: 60000,
              createdAt: new Date(),
              updatedAt: new Date(),
              deletedAt: null,
            },
          ],
        },
      }));

      const findActiveById = jest.fn().mockResolvedValue(mockAccount);
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue(historyRows);
      const findByRiotAccountId = jest.fn().mockResolvedValue([]);
      const buildReport = jest.fn().mockResolvedValue({
        matchId: 'match5',
        win: true,
        championName: 'Annie',
        summonerName: 'PlayerSix#NA1',
        profileIconUrl: 'http://example.com/icon.png',
        kills: 11,
        deaths: 2,
        assists: 10,
        kda: 10.5,
        csPerMin: 13.33,
        goldPerMin: 633,
        visionScore: 25,
        killParticipation: 1.0,
        largestKillingSpree: 6,
        comparison: null,
      });

      const service = new DashboardService(
        makeRiotAccountRepository(undefined, findActiveById),
        makeMatchParticipantRepository(findHistoryByRiotAccountId),
        makeRankedEntryRepository(findByRiotAccountId),
        makePostGameReportService(buildReport),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      const result = await service.getSummary('acc6');

      expect(result.performance).not.toBeNull();
      expect(result.performance!.avgScore).toBeGreaterThan(0);
      expect(result.performance!.consistency).toBeDefined();
      expect(result.performance!.trend).toBeDefined();
      expect(result.performance!.trend.classification).not.toBe('dados_insuficientes');
    });

    it('falha do buildReport nao quebra summary, retorna lastMatch null + logger.warn', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc8',
        userId: 'user8',
        puuid: 'puuid8',
        gameName: 'PlayerEight',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const historyRows = [
        {
          id: 'part1',
          matchId: 'match1',
          puuid: 'puuid8',
          riotAccountId: 'acc8',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: true,
          kills: 5,
          deaths: 2,
          assists: 10,
          cs: 300,
          goldEarned: 15000,
          visionScore: 20,
          totalDamageToChampions: 60000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match1',
            queueId: 420,
            gameCreation: new Date(),
            gameDuration: 1800,
            gameVersion: '14.13.1234567',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            participants: [],
          },
        },
      ];

      const findActiveById = jest.fn().mockResolvedValue(mockAccount);
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue(historyRows);
      const findByRiotAccountId = jest.fn().mockResolvedValue([]);
      const buildReport = jest.fn().mockRejectedValue(new Error('Match not found'));
      const warn = jest.fn();

      const service = new DashboardService(
        makeRiotAccountRepository(undefined, findActiveById),
        makeMatchParticipantRepository(findHistoryByRiotAccountId),
        makeRankedEntryRepository(findByRiotAccountId),
        makePostGameReportService(buildReport),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(warn),
      );

      const result = await service.getSummary('acc8');

      expect(result.lastMatch).toBeNull();
      expect(result.matchesPlayed).toBe(1);
      expect(result.winratePct).toBe(100);
      expect(warn).toHaveBeenCalled();
    });

    it('retorna ranked entries para conta', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc9',
        userId: 'user9',
        puuid: 'puuid9',
        gameName: 'PlayerNine',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const mockRankedEntries: RankedEntry[] = [
        {
          id: 'ranked1',
          riotAccountId: 'acc9',
          queueType: 'RANKED_SOLO_5x5',
          tier: 'GOLD',
          rank: 'II',
          leaguePoints: 50,
          wins: 100,
          losses: 80,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
        {
          id: 'ranked2',
          riotAccountId: 'acc9',
          queueType: 'RANKED_FLEX_SR',
          tier: 'SILVER',
          rank: 'I',
          leaguePoints: 75,
          wins: 50,
          losses: 40,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      ];

      const findActiveById = jest.fn().mockResolvedValue(mockAccount);
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue([]);
      const findByRiotAccountId = jest.fn().mockResolvedValue(mockRankedEntries);

      const service = new DashboardService(
        makeRiotAccountRepository(undefined, findActiveById),
        makeMatchParticipantRepository(findHistoryByRiotAccountId),
        makeRankedEntryRepository(findByRiotAccountId),
        makePostGameReportService(),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      const result = await service.getSummary('acc9');

      expect(result.ranked).toHaveLength(2);
      expect(result.ranked[0]).toEqual({
        queueType: 'RANKED_SOLO_5x5',
        tier: 'GOLD',
        rank: 'II',
        leaguePoints: 50,
        wins: 100,
        losses: 80,
      });
      expect(result.ranked[1]).toEqual({
        queueType: 'RANKED_FLEX_SR',
        tier: 'SILVER',
        rank: 'I',
        leaguePoints: 75,
        wins: 50,
        losses: 40,
      });
    });
  });

  describe('getMatches', () => {
    it('lanca NotFoundException se conta inexistente', async () => {
      const findActiveById = jest.fn().mockResolvedValue(null);

      const service = new DashboardService(
        makeRiotAccountRepository(undefined, findActiveById),
        makeMatchParticipantRepository(),
        makeRankedEntryRepository(),
        makePostGameReportService(),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      await expect(service.getMatches('nonexistent', { page: 1, pageSize: 10 })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('retorna items vazio sem historico', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc1',
        userId: 'user1',
        puuid: 'puuid1',
        gameName: 'Player',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const findActiveById = jest.fn().mockResolvedValue(mockAccount);
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue([]);

      const service = new DashboardService(
        makeRiotAccountRepository(undefined, findActiveById),
        makeMatchParticipantRepository(findHistoryByRiotAccountId),
        makeRankedEntryRepository(),
        makePostGameReportService(),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      const result = await service.getMatches('acc1', { page: 1, pageSize: 10 });

      expect(result.items).toHaveLength(0);
      expect(result.total).toBe(0);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(10);
    });

    it('aplica filtro queueId corretamente', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc2',
        userId: 'user2',
        puuid: 'puuid2',
        gameName: 'Player',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const historyRows = [
        {
          id: 'part1',
          matchId: 'match1',
          puuid: 'puuid2',
          riotAccountId: 'acc2',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: true,
          kills: 5,
          deaths: 2,
          assists: 10,
          cs: 300,
          goldEarned: 15000,
          visionScore: 20,
          totalDamageToChampions: 60000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match1',
            queueId: 420,
            gameCreation: new Date(),
            gameDuration: 1800,
            gameVersion: '14.13.1234567',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            participants: [],
          },
        },
        {
          id: 'part2',
          matchId: 'match2',
          puuid: 'puuid2',
          riotAccountId: 'acc2',
          championId: 25,
          championName: 'Morgana',
          teamId: 100,
          lane: 'SUPPORT',
          win: false,
          kills: 1,
          deaths: 3,
          assists: 15,
          cs: 50,
          goldEarned: 8000,
          visionScore: 30,
          totalDamageToChampions: 20000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match2',
            queueId: 430,
            gameCreation: new Date(),
            gameDuration: 1800,
            gameVersion: '14.13.1234567',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            participants: [],
          },
        },
      ];

      const findActiveById = jest.fn().mockResolvedValue(mockAccount);
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue(historyRows);

      const service = new DashboardService(
        makeRiotAccountRepository(undefined, findActiveById),
        makeMatchParticipantRepository(findHistoryByRiotAccountId),
        makeRankedEntryRepository(),
        makePostGameReportService(),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      const result = await service.getMatches('acc2', { queueId: 420, page: 1, pageSize: 10 });

      expect(result.items).toHaveLength(1);
      expect(result.items[0].matchId).toBe('match1');
      expect(result.total).toBe(1);
    });

    it('aplica filtro result=win corretamente', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc3',
        userId: 'user3',
        puuid: 'puuid3',
        gameName: 'Player',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const historyRows = [
        {
          id: 'part1',
          matchId: 'match1',
          puuid: 'puuid3',
          riotAccountId: 'acc3',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: true,
          kills: 5,
          deaths: 2,
          assists: 10,
          cs: 300,
          goldEarned: 15000,
          visionScore: 20,
          totalDamageToChampions: 60000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match1',
            queueId: 420,
            gameCreation: new Date(),
            gameDuration: 1800,
            gameVersion: '14.13.1234567',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            participants: [],
          },
        },
        {
          id: 'part2',
          matchId: 'match2',
          puuid: 'puuid3',
          riotAccountId: 'acc3',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: false,
          kills: 1,
          deaths: 5,
          assists: 3,
          cs: 150,
          goldEarned: 8000,
          visionScore: 10,
          totalDamageToChampions: 20000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match2',
            queueId: 420,
            gameCreation: new Date(),
            gameDuration: 1800,
            gameVersion: '14.13.1234567',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            participants: [],
          },
        },
      ];

      const findActiveById = jest.fn().mockResolvedValue(mockAccount);
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue(historyRows);

      const service = new DashboardService(
        makeRiotAccountRepository(undefined, findActiveById),
        makeMatchParticipantRepository(findHistoryByRiotAccountId),
        makeRankedEntryRepository(),
        makePostGameReportService(),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      const result = await service.getMatches('acc3', { result: 'win', page: 1, pageSize: 10 });

      expect(result.items).toHaveLength(1);
      expect(result.items[0].win).toBe(true);
      expect(result.total).toBe(1);
    });

    it('aplica filtro champion com prefix case-insensitive', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc4',
        userId: 'user4',
        puuid: 'puuid4',
        gameName: 'Player',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const historyRows = [
        {
          id: 'part1',
          matchId: 'match1',
          puuid: 'puuid4',
          riotAccountId: 'acc4',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: true,
          kills: 5,
          deaths: 2,
          assists: 10,
          cs: 300,
          goldEarned: 15000,
          visionScore: 20,
          totalDamageToChampions: 60000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match1',
            queueId: 420,
            gameCreation: new Date(),
            gameDuration: 1800,
            gameVersion: '14.13.1234567',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            participants: [],
          },
        },
        {
          id: 'part2',
          matchId: 'match2',
          puuid: 'puuid4',
          riotAccountId: 'acc4',
          championId: 25,
          championName: 'Morgana',
          teamId: 100,
          lane: 'SUPPORT',
          win: false,
          kills: 1,
          deaths: 3,
          assists: 15,
          cs: 50,
          goldEarned: 8000,
          visionScore: 30,
          totalDamageToChampions: 20000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match2',
            queueId: 420,
            gameCreation: new Date(),
            gameDuration: 1800,
            gameVersion: '14.13.1234567',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            participants: [],
          },
        },
      ];

      const findActiveById = jest.fn().mockResolvedValue(mockAccount);
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue(historyRows);

      const service = new DashboardService(
        makeRiotAccountRepository(undefined, findActiveById),
        makeMatchParticipantRepository(findHistoryByRiotAccountId),
        makeRankedEntryRepository(),
        makePostGameReportService(),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      const result = await service.getMatches('acc4', { champion: 'ann', page: 1, pageSize: 10 });

      expect(result.items).toHaveLength(1);
      expect(result.items[0].championName).toBe('Annie');
      expect(result.total).toBe(1);
    });

    it('paginacao: page 2 com pageSize 1 retorna segundo item', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc5',
        userId: 'user5',
        puuid: 'puuid5',
        gameName: 'Player',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const historyRows = [
        {
          id: 'part1',
          matchId: 'match1',
          puuid: 'puuid5',
          riotAccountId: 'acc5',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: true,
          kills: 5,
          deaths: 2,
          assists: 10,
          cs: 300,
          goldEarned: 15000,
          visionScore: 20,
          totalDamageToChampions: 60000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match1',
            queueId: 420,
            gameCreation: new Date(),
            gameDuration: 1800,
            gameVersion: '14.13.1234567',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            participants: [],
          },
        },
        {
          id: 'part2',
          matchId: 'match2',
          puuid: 'puuid5',
          riotAccountId: 'acc5',
          championId: 25,
          championName: 'Morgana',
          teamId: 100,
          lane: 'SUPPORT',
          win: false,
          kills: 1,
          deaths: 3,
          assists: 15,
          cs: 50,
          goldEarned: 8000,
          visionScore: 30,
          totalDamageToChampions: 20000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match2',
            queueId: 420,
            gameCreation: new Date(),
            gameDuration: 1800,
            gameVersion: '14.13.1234567',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            participants: [],
          },
        },
      ];

      const findActiveById = jest.fn().mockResolvedValue(mockAccount);
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue(historyRows);

      const service = new DashboardService(
        makeRiotAccountRepository(undefined, findActiveById),
        makeMatchParticipantRepository(findHistoryByRiotAccountId),
        makeRankedEntryRepository(),
        makePostGameReportService(),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      const result = await service.getMatches('acc5', { page: 2, pageSize: 1 });

      expect(result.items).toHaveLength(1);
      expect(result.items[0].matchId).toBe('match2');
      expect(result.total).toBe(2);
      expect(result.page).toBe(2);
    });

    it('paginacao out-of-range retorna items vazio com total correto', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc6',
        userId: 'user6',
        puuid: 'puuid6',
        gameName: 'Player',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const historyRows = [
        {
          id: 'part1',
          matchId: 'match1',
          puuid: 'puuid6',
          riotAccountId: 'acc6',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: true,
          kills: 5,
          deaths: 2,
          assists: 10,
          cs: 300,
          goldEarned: 15000,
          visionScore: 20,
          totalDamageToChampions: 60000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match1',
            queueId: 420,
            gameCreation: new Date(),
            gameDuration: 1800,
            gameVersion: '14.13.1234567',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
            participants: [],
          },
        },
      ];

      const findActiveById = jest.fn().mockResolvedValue(mockAccount);
      const findHistoryByRiotAccountId = jest.fn().mockResolvedValue(historyRows);

      const service = new DashboardService(
        makeRiotAccountRepository(undefined, findActiveById),
        makeMatchParticipantRepository(findHistoryByRiotAccountId),
        makeRankedEntryRepository(),
        makePostGameReportService(),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      const result = await service.getMatches('acc6', { page: 5, pageSize: 10 });

      expect(result.items).toHaveLength(0);
      expect(result.total).toBe(1);
      expect(result.page).toBe(5);
      expect(result.pageSize).toBe(10);
    });
  });

  describe('getMatchDetail', () => {
    it('lanca NotFoundException se match nao encontrado', async () => {
      const buildReport = jest.fn().mockRejectedValue(new NotFoundException('Match not found'));

      const service = new DashboardService(
        makeRiotAccountRepository(),
        makeMatchParticipantRepository(),
        makeRankedEntryRepository(),
        makePostGameReportService(buildReport),
        makeMatchRepository(),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      await expect(service.getMatchDetail('match999', 'acc1')).rejects.toThrow(NotFoundException);
    });

    it('retorna detail com timeline null se MatchTimeline nao existe', async () => {
      const mockReport: PostGameReportDto = {
        matchId: 'match1',
        win: true,
        championName: 'Annie',
        summonerName: 'Player#NA1',
        profileIconUrl: 'http://example.com/icon.png',
        kills: 5,
        deaths: 2,
        assists: 10,
        kda: 7.5,
        csPerMin: 10,
        goldPerMin: 500,
        visionScore: 20,
        killParticipation: 0.8,
        largestKillingSpree: 5,
        comparison: null,
      };

      const mockMatch = {
        id: 'match1',
        queueId: 420,
        gameCreation: new Date('2024-01-15T10:30:00Z'),
        gameDuration: 1800,
        gameVersion: '14.13.1234567',
        rawData: {},
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
        participants: [],
      };

      const mockParticipant = {
        id: 'part1',
        matchId: 'match1',
        puuid: 'puuid1',
        riotAccountId: 'acc1',
        championId: 1,
        championName: 'Annie',
        teamId: 100,
        lane: 'MIDDLE',
        win: true,
        kills: 5,
        deaths: 2,
        assists: 10,
        cs: 300,
        goldEarned: 15000,
        visionScore: 20,
        totalDamageToChampions: 60000,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const buildReport = jest.fn().mockResolvedValue(mockReport);
      const findById = jest.fn().mockResolvedValue(mockMatch);
      const findByMatchId = jest.fn().mockResolvedValue([mockParticipant]);
      const findMatchTimelineId = jest.fn().mockResolvedValue(null);

      const service = new DashboardService(
        makeRiotAccountRepository(),
        makeMatchParticipantRepository(undefined, findByMatchId),
        makeRankedEntryRepository(),
        makePostGameReportService(buildReport),
        makeMatchRepository(findById),
        makeMatchTimelineRepository(findMatchTimelineId),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      const result = await service.getMatchDetail('match1', 'acc1');

      expect(result.timeline).toBeNull();
      expect(result.report).toEqual(mockReport);
      expect(result.gameCreation).toBe('2024-01-15T10:30:00.000Z');
      expect(result.gameDurationSeconds).toBe(1800);
      expect(result.queueLabel).toBe('Ranked Solo/Duo');
    });

    it('retorna coachAnalysis null se CoachAdvice nao existe', async () => {
      const mockReport: PostGameReportDto = {
        matchId: 'match1',
        win: true,
        championName: 'Annie',
        summonerName: 'Player#NA1',
        profileIconUrl: 'http://example.com/icon.png',
        kills: 5,
        deaths: 2,
        assists: 10,
        kda: 7.5,
        csPerMin: 10,
        goldPerMin: 500,
        visionScore: 20,
        killParticipation: 0.8,
        largestKillingSpree: 5,
        comparison: null,
      };

      const mockMatch = {
        id: 'match1',
        queueId: 420,
        gameCreation: new Date(),
        gameDuration: 1800,
        gameVersion: '14.13.1234567',
        rawData: {},
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
        participants: [],
      };

      const mockParticipant = {
        id: 'part1',
        matchId: 'match1',
        puuid: 'puuid1',
        riotAccountId: 'acc1',
        championId: 1,
        championName: 'Annie',
        teamId: 100,
        lane: 'MIDDLE',
        win: true,
        kills: 5,
        deaths: 2,
        assists: 10,
        cs: 300,
        goldEarned: 15000,
        visionScore: 20,
        totalDamageToChampions: 60000,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const buildReport = jest.fn().mockResolvedValue(mockReport);
      const findById = jest.fn().mockResolvedValue(mockMatch);
      const findByMatchId = jest.fn().mockResolvedValue([mockParticipant]);
      const findMatchTimelineId = jest.fn().mockResolvedValue(null);
      const findCoachAdvice = jest.fn().mockResolvedValue(null);

      const service = new DashboardService(
        makeRiotAccountRepository(),
        makeMatchParticipantRepository(undefined, findByMatchId),
        makeRankedEntryRepository(),
        makePostGameReportService(buildReport),
        makeMatchRepository(findById),
        makeMatchTimelineRepository(findMatchTimelineId),
        makeCoachAdviceRepository(findCoachAdvice),
        makeLoggerService(),
      );

      const result = await service.getMatchDetail('match1', 'acc1');

      expect(result.coachAnalysis).toBeNull();
    });

    it('retorna coachAnalysis com listas vazias se analysis JSON ausente', async () => {
      const mockReport: PostGameReportDto = {
        matchId: 'match1',
        win: true,
        championName: 'Annie',
        summonerName: 'Player#NA1',
        profileIconUrl: 'http://example.com/icon.png',
        kills: 5,
        deaths: 2,
        assists: 10,
        kda: 7.5,
        csPerMin: 10,
        goldPerMin: 500,
        visionScore: 20,
        killParticipation: 0.8,
        largestKillingSpree: 5,
        comparison: null,
      };

      const mockMatch = {
        id: 'match1',
        queueId: 420,
        gameCreation: new Date(),
        gameDuration: 1800,
        gameVersion: '14.13.1234567',
        rawData: {},
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
        participants: [],
      };

      const mockParticipant = {
        id: 'part1',
        matchId: 'match1',
        puuid: 'puuid1',
        riotAccountId: 'acc1',
        championId: 1,
        championName: 'Annie',
        teamId: 100,
        lane: 'MIDDLE',
        win: true,
        kills: 5,
        deaths: 2,
        assists: 10,
        cs: 300,
        goldEarned: 15000,
        visionScore: 20,
        totalDamageToChampions: 60000,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const mockCoachAdvice = {
        id: 'coach1',
        riotAccountId: 'acc1',
        matchId: 'match1',
        summary: 'Boa partida',
        analysis: {},
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const buildReport = jest.fn().mockResolvedValue(mockReport);
      const findById = jest.fn().mockResolvedValue(mockMatch);
      const findByMatchId = jest.fn().mockResolvedValue([mockParticipant]);
      const findMatchTimelineId = jest.fn().mockResolvedValue(null);
      const findCoachAdvice = jest.fn().mockResolvedValue(mockCoachAdvice);

      const service = new DashboardService(
        makeRiotAccountRepository(),
        makeMatchParticipantRepository(undefined, findByMatchId),
        makeRankedEntryRepository(),
        makePostGameReportService(buildReport),
        makeMatchRepository(findById),
        makeMatchTimelineRepository(findMatchTimelineId),
        makeCoachAdviceRepository(findCoachAdvice),
        makeLoggerService(),
      );

      const result = await service.getMatchDetail('match1', 'acc1');

      expect(result.coachAnalysis).not.toBeNull();
      expect(result.coachAnalysis!.summary).toBe('Boa partida');
      expect(result.coachAnalysis!.mistakes).toEqual([]);
      expect(result.coachAnalysis!.strengths).toEqual([]);
      expect(result.coachAnalysis!.nextSteps).toEqual([]);
    });

    it('retorna coachAnalysis com listas preenchidas quando presentes', async () => {
      const mockReport: PostGameReportDto = {
        matchId: 'match1',
        win: true,
        championName: 'Annie',
        summonerName: 'Player#NA1',
        profileIconUrl: 'http://example.com/icon.png',
        kills: 5,
        deaths: 2,
        assists: 10,
        kda: 7.5,
        csPerMin: 10,
        goldPerMin: 500,
        visionScore: 20,
        killParticipation: 0.8,
        largestKillingSpree: 5,
        comparison: null,
      };

      const mockMatch = {
        id: 'match1',
        queueId: 420,
        gameCreation: new Date(),
        gameDuration: 1800,
        gameVersion: '14.13.1234567',
        rawData: {},
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
        participants: [],
      };

      const mockParticipant = {
        id: 'part1',
        matchId: 'match1',
        puuid: 'puuid1',
        riotAccountId: 'acc1',
        championId: 1,
        championName: 'Annie',
        teamId: 100,
        lane: 'MIDDLE',
        win: true,
        kills: 5,
        deaths: 2,
        assists: 10,
        cs: 300,
        goldEarned: 15000,
        visionScore: 20,
        totalDamageToChampions: 60000,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const mockCoachAdvice = {
        id: 'coach1',
        riotAccountId: 'acc1',
        matchId: 'match1',
        summary: 'Boa partida',
        analysis: {
          mistakes: ['Nao cuidou da map control'],
          strengths: ['Bom farming', 'Otimo teamfighting'],
          nextSteps: ['Melhorar visao'],
        },
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const buildReport = jest.fn().mockResolvedValue(mockReport);
      const findById = jest.fn().mockResolvedValue(mockMatch);
      const findByMatchId = jest.fn().mockResolvedValue([mockParticipant]);
      const findMatchTimelineId = jest.fn().mockResolvedValue(null);
      const findCoachAdvice = jest.fn().mockResolvedValue(mockCoachAdvice);

      const service = new DashboardService(
        makeRiotAccountRepository(),
        makeMatchParticipantRepository(undefined, findByMatchId),
        makeRankedEntryRepository(),
        makePostGameReportService(buildReport),
        makeMatchRepository(findById),
        makeMatchTimelineRepository(findMatchTimelineId),
        makeCoachAdviceRepository(findCoachAdvice),
        makeLoggerService(),
      );

      const result = await service.getMatchDetail('match1', 'acc1');

      expect(result.coachAnalysis).not.toBeNull();
      expect(result.coachAnalysis!.mistakes).toEqual(['Nao cuidou da map control']);
      expect(result.coachAnalysis!.strengths).toEqual(['Bom farming', 'Otimo teamfighting']);
      expect(result.coachAnalysis!.nextSteps).toEqual(['Melhorar visao']);
    });
  });
});
