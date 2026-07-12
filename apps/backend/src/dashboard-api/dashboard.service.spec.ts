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

    it('prova que delta positivo = melhoria na ultima partida', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc7',
        userId: 'user7',
        puuid: 'puuid7',
        gameName: 'PlayerSeven',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const historyRows = [
        {
          id: 'part5',
          matchId: 'match5',
          puuid: 'puuid7',
          riotAccountId: 'acc7',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: true,
          kills: 10,
          deaths: 1,
          assists: 15,
          cs: 400,
          goldEarned: 20000,
          visionScore: 30,
          totalDamageToChampions: 80000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match5',
            queueId: 420,
            gameCreation: new Date('2024-01-06'),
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
          id: 'part4',
          matchId: 'match4',
          puuid: 'puuid7',
          riotAccountId: 'acc7',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: true,
          kills: 9,
          deaths: 2,
          assists: 14,
          cs: 390,
          goldEarned: 19500,
          visionScore: 28,
          totalDamageToChampions: 78000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match4',
            queueId: 420,
            gameCreation: new Date('2024-01-05'),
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
          id: 'part3',
          matchId: 'match3',
          puuid: 'puuid7',
          riotAccountId: 'acc7',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: true,
          kills: 8,
          deaths: 3,
          assists: 13,
          cs: 380,
          goldEarned: 19000,
          visionScore: 26,
          totalDamageToChampions: 76000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match3',
            queueId: 420,
            gameCreation: new Date('2024-01-04'),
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
          puuid: 'puuid7',
          riotAccountId: 'acc7',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: false,
          kills: 2,
          deaths: 6,
          assists: 3,
          cs: 150,
          goldEarned: 8000,
          visionScore: 10,
          totalDamageToChampions: 30000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match2',
            queueId: 420,
            gameCreation: new Date('2024-01-03'),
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
          id: 'part1',
          matchId: 'match1',
          puuid: 'puuid7',
          riotAccountId: 'acc7',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: false,
          kills: 1,
          deaths: 7,
          assists: 2,
          cs: 140,
          goldEarned: 7500,
          visionScore: 9,
          totalDamageToChampions: 28000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match1',
            queueId: 420,
            gameCreation: new Date('2024-01-02'),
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
          id: 'part0',
          matchId: 'match0',
          puuid: 'puuid7',
          riotAccountId: 'acc7',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MIDDLE',
          win: false,
          kills: 0,
          deaths: 8,
          assists: 1,
          cs: 130,
          goldEarned: 7000,
          visionScore: 8,
          totalDamageToChampions: 25000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          match: {
            id: 'match0',
            queueId: 420,
            gameCreation: new Date('2024-01-01'),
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
      const buildReport = jest.fn().mockResolvedValue({
        matchId: 'match5',
        win: true,
        championName: 'Annie',
        summonerName: 'PlayerSeven#NA1',
        profileIconUrl: 'http://example.com/icon.png',
        kills: 10,
        deaths: 1,
        assists: 15,
        kda: 12.5,
        csPerMin: 13.33,
        goldPerMin: 667,
        visionScore: 30,
        killParticipation: 1.0,
        largestKillingSpree: 10,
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

      const result = await service.getSummary('acc7');

      expect(result.performance).not.toBeNull();
      expect(result.performance!.trend.delta).toBeGreaterThan(0);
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

    it('combina filtros queueId + result + champion simultaneamente', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc7',
        userId: 'user7',
        puuid: 'puuid7',
        gameName: 'Player',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const buildRow = (
        matchId: string,
        queueId: number,
        win: boolean,
        championName: string,
      ) => ({
        id: `part-${matchId}`,
        matchId,
        puuid: 'puuid7',
        riotAccountId: 'acc7',
        championId: 1,
        championName,
        teamId: 100,
        lane: 'MIDDLE',
        win,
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
          id: matchId,
          queueId,
          gameCreation: new Date(),
          gameDuration: 1800,
          gameVersion: '14.13.1234567',
          rawData: {},
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          participants: [],
        },
      });

      const historyRows = [
        buildRow('match1', 420, true, 'Annie'), // satisfaz todos os filtros
        buildRow('match2', 420, true, 'Morgana'), // falha champion
        buildRow('match3', 420, false, 'Annie'), // falha result
        buildRow('match4', 430, true, 'Annie'), // falha queueId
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

      const result = await service.getMatches('acc7', {
        queueId: 420,
        result: 'win',
        champion: 'ann',
        page: 1,
        pageSize: 10,
      });

      expect(result.items).toHaveLength(1);
      expect(result.items[0].matchId).toBe('match1');
      expect(result.total).toBe(1);
    });

    it('pageSize eh respeitado quando ha mais itens filtrados do que o tamanho da pagina', async () => {
      const mockAccount: RiotAccount = {
        id: 'acc8',
        userId: 'user8',
        puuid: 'puuid8',
        gameName: 'Player',
        tagLine: 'NA1',
        region: 'NA1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const historyRows = Array.from({ length: 5 }, (_, i) => ({
        id: `partPS${i}`,
        matchId: `matchPS${i}`,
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
          id: `matchPS${i}`,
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
      }));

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

      const result = await service.getMatches('acc8', { champion: 'ann', page: 1, pageSize: 2 });

      expect(result.items).toHaveLength(2);
      expect(result.total).toBe(5);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(2);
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

    it('retorna timeline completa (goldCurve, csCurve, damageDistribution, teamfights, objectives com soul true)', async () => {
      const puuids = Array.from({ length: 10 }, (_, i) => `PUUID_${i + 1}`);
      const playerPuuid = puuids[0]; // index 0 -> participantId 1

      const makeParticipantFrame = (participantId: number) => ({ participantId });

      const rawMatch = {
        metadata: { matchId: 'matchTL1', participants: puuids },
        info: {
          participants: [
            {
              puuid: playerPuuid,
              teamId: 100,
              physicalDamageDealtToChampions: 6000,
              magicDamageDealtToChampions: 3000,
              trueDamageDealtToChampions: 1000,
              totalDamageDealtToChampions: 10000,
            },
            { puuid: 'PUUID_2', teamId: 100 },
            { puuid: 'PUUID_3', teamId: 100 },
            { puuid: 'PUUID_4', teamId: 100 },
            { puuid: 'PUUID_5', teamId: 100 },
            { puuid: 'PUUID_6', teamId: 200 },
            { puuid: 'PUUID_7', teamId: 200 },
            { puuid: 'PUUID_8', teamId: 200 },
            { puuid: 'PUUID_9', teamId: 200 },
            { puuid: 'PUUID_10', teamId: 200 },
          ],
          teams: [
            {
              teamId: 100,
              win: true,
              objectives: {
                dragon: { kills: 4 },
                baron: { kills: 1 },
                riftHerald: { kills: 2 },
                tower: { kills: 5 },
                inhibitor: { kills: 1 },
              },
            },
            {
              teamId: 200,
              win: false,
              objectives: {
                dragon: { kills: 1 },
                baron: { kills: 0 },
                riftHerald: { kills: 0 },
                tower: { kills: 2 },
                inhibitor: { kills: 0 },
              },
            },
          ],
        },
      };

      const rawTimeline = {
        metadata: { matchId: 'matchTL1', participants: puuids },
        info: {
          frameInterval: 60000,
          frames: [
            {
              timestamp: 0,
              participantFrames: {
                '1': {
                  participantId: 1,
                  totalGold: 500,
                  currentGold: 500,
                  level: 1,
                  xp: 200,
                  minionsKilled: 10,
                  jungleMinionsKilled: 0,
                  position: { x: 100, y: 100 },
                },
                '2': makeParticipantFrame(2),
                '3': makeParticipantFrame(3),
                '4': makeParticipantFrame(4),
                '5': makeParticipantFrame(5),
                '6': makeParticipantFrame(6),
                '7': makeParticipantFrame(7),
                '8': makeParticipantFrame(8),
                '9': makeParticipantFrame(9),
                '10': makeParticipantFrame(10),
              },
              events: [],
            },
            {
              timestamp: 600000,
              participantFrames: {
                '1': {
                  participantId: 1,
                  totalGold: 3000,
                  currentGold: 1000,
                  level: 6,
                  xp: 1500,
                  minionsKilled: 50,
                  jungleMinionsKilled: 5,
                  position: { x: 5000, y: 5000 },
                },
                '2': makeParticipantFrame(2),
                '3': makeParticipantFrame(3),
                '4': makeParticipantFrame(4),
                '5': makeParticipantFrame(5),
                '6': makeParticipantFrame(6),
                '7': makeParticipantFrame(7),
                '8': makeParticipantFrame(8),
                '9': makeParticipantFrame(9),
                '10': makeParticipantFrame(10),
              },
              events: [
                {
                  type: 'CHAMPION_KILL',
                  timestamp: 601000,
                  killerId: 1,
                  victimId: 6,
                  assistingParticipantIds: [2, 3],
                  position: { x: 5000, y: 5000 },
                },
                {
                  type: 'CHAMPION_KILL',
                  timestamp: 603000,
                  killerId: 6,
                  victimId: 2,
                  assistingParticipantIds: [7],
                  position: { x: 5100, y: 5100 },
                },
                {
                  type: 'CHAMPION_KILL',
                  timestamp: 606000,
                  killerId: 3,
                  victimId: 7,
                  assistingParticipantIds: [1],
                  position: { x: 5200, y: 5200 },
                },
              ],
            },
          ],
        },
      };

      const mockReport: PostGameReportDto = {
        matchId: 'matchTL1',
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
        id: 'matchTL1',
        queueId: 420,
        gameCreation: new Date('2024-02-01T00:00:00Z'),
        gameDuration: 1800,
        gameVersion: '14.13.1234567',
        rawData: rawMatch,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const mockParticipant = {
        id: 'partTL1',
        matchId: 'matchTL1',
        puuid: playerPuuid,
        riotAccountId: 'accTL1',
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
        totalDamageToChampions: 10000,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const mockTimelineRow = {
        id: 'tlTL1',
        matchId: 'matchTL1',
        rawData: rawTimeline,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const buildReport = jest.fn().mockResolvedValue(mockReport);
      const findById = jest.fn().mockResolvedValue(mockMatch);
      const findByMatchId = jest.fn().mockResolvedValue([mockParticipant]);
      const findMatchTimelineId = jest.fn().mockResolvedValue(mockTimelineRow);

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

      const result = await service.getMatchDetail('matchTL1', 'accTL1');

      expect(result.timeline).not.toBeNull();

      expect(result.timeline!.goldCurve).toEqual([
        { timestamp: 0, totalGold: 500, xp: 200, level: 1 },
        { timestamp: 600000, totalGold: 3000, xp: 1500, level: 6 },
      ]);

      expect(result.timeline!.csCurve).toEqual([
        { timestamp: 0, cs: 10 },
        { timestamp: 600000, cs: 55 },
      ]);

      expect(result.timeline!.damageDistribution).toEqual({
        physical: 0.6,
        magic: 0.3,
        true: 0.1,
      });

      expect(result.timeline!.teamfights).toHaveLength(1);
      expect(result.timeline!.teamfights[0]).toEqual({
        startTimestamp: 601000,
        endTimestamp: 606000,
        kills: 3,
        participated: true,
        killsByTeam: { 100: 2, 200: 1 },
      });

      expect(result.timeline!.objectives).toEqual({
        dragons: 4,
        barons: 1,
        heralds: 2,
        towers: 5,
        inhibitors: 1,
        soul: true,
      });
    });

    it('retorna objectives.soul false quando dragonKills < 4', async () => {
      const puuids = Array.from({ length: 10 }, (_, i) => `PUUID_${i + 1}`);
      const playerPuuid = puuids[0];

      const makeParticipantFrame = (participantId: number) => ({ participantId });

      const rawMatch = {
        metadata: { matchId: 'matchTL2', participants: puuids },
        info: {
          participants: [
            {
              puuid: playerPuuid,
              teamId: 100,
              physicalDamageDealtToChampions: 6000,
              magicDamageDealtToChampions: 3000,
              trueDamageDealtToChampions: 1000,
              totalDamageDealtToChampions: 10000,
            },
            { puuid: 'PUUID_2', teamId: 100 },
            { puuid: 'PUUID_3', teamId: 100 },
            { puuid: 'PUUID_4', teamId: 100 },
            { puuid: 'PUUID_5', teamId: 100 },
            { puuid: 'PUUID_6', teamId: 200 },
            { puuid: 'PUUID_7', teamId: 200 },
            { puuid: 'PUUID_8', teamId: 200 },
            { puuid: 'PUUID_9', teamId: 200 },
            { puuid: 'PUUID_10', teamId: 200 },
          ],
          teams: [
            {
              teamId: 100,
              win: true,
              objectives: {
                dragon: { kills: 2 },
                baron: { kills: 1 },
                riftHerald: { kills: 2 },
                tower: { kills: 5 },
                inhibitor: { kills: 1 },
              },
            },
            {
              teamId: 200,
              win: false,
              objectives: {
                dragon: { kills: 1 },
                baron: { kills: 0 },
                riftHerald: { kills: 0 },
                tower: { kills: 2 },
                inhibitor: { kills: 0 },
              },
            },
          ],
        },
      };

      const rawTimeline = {
        metadata: { matchId: 'matchTL2', participants: puuids },
        info: {
          frameInterval: 60000,
          frames: [
            {
              timestamp: 0,
              participantFrames: {
                '1': { participantId: 1, totalGold: 500, xp: 200, level: 1, minionsKilled: 10, jungleMinionsKilled: 0 },
                '2': makeParticipantFrame(2),
                '3': makeParticipantFrame(3),
                '4': makeParticipantFrame(4),
                '5': makeParticipantFrame(5),
                '6': makeParticipantFrame(6),
                '7': makeParticipantFrame(7),
                '8': makeParticipantFrame(8),
                '9': makeParticipantFrame(9),
                '10': makeParticipantFrame(10),
              },
              events: [],
            },
            {
              timestamp: 600000,
              participantFrames: {
                '1': { participantId: 1, totalGold: 3000, xp: 1500, level: 6, minionsKilled: 50, jungleMinionsKilled: 5 },
                '2': makeParticipantFrame(2),
                '3': makeParticipantFrame(3),
                '4': makeParticipantFrame(4),
                '5': makeParticipantFrame(5),
                '6': makeParticipantFrame(6),
                '7': makeParticipantFrame(7),
                '8': makeParticipantFrame(8),
                '9': makeParticipantFrame(9),
                '10': makeParticipantFrame(10),
              },
              events: [
                {
                  type: 'CHAMPION_KILL',
                  timestamp: 601000,
                  killerId: 1,
                  victimId: 6,
                  assistingParticipantIds: [2, 3],
                  position: { x: 5000, y: 5000 },
                },
                {
                  type: 'CHAMPION_KILL',
                  timestamp: 603000,
                  killerId: 6,
                  victimId: 2,
                  assistingParticipantIds: [7],
                  position: { x: 5100, y: 5100 },
                },
                {
                  type: 'CHAMPION_KILL',
                  timestamp: 606000,
                  killerId: 3,
                  victimId: 7,
                  assistingParticipantIds: [1],
                  position: { x: 5200, y: 5200 },
                },
              ],
            },
          ],
        },
      };

      const mockReport: PostGameReportDto = {
        matchId: 'matchTL2',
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
        id: 'matchTL2',
        queueId: 420,
        gameCreation: new Date('2024-02-02T00:00:00Z'),
        gameDuration: 1800,
        gameVersion: '14.13.1234567',
        rawData: rawMatch,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const mockParticipant = {
        id: 'partTL2',
        matchId: 'matchTL2',
        puuid: playerPuuid,
        riotAccountId: 'accTL2',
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
        totalDamageToChampions: 10000,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const mockTimelineRow = {
        id: 'tlTL2',
        matchId: 'matchTL2',
        rawData: rawTimeline,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const buildReport = jest.fn().mockResolvedValue(mockReport);
      const findById = jest.fn().mockResolvedValue(mockMatch);
      const findByMatchId = jest.fn().mockResolvedValue([mockParticipant]);
      const findMatchTimelineId = jest.fn().mockResolvedValue(mockTimelineRow);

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

      const result = await service.getMatchDetail('matchTL2', 'accTL2');

      expect(result.timeline).not.toBeNull();
      expect(result.timeline!.objectives).toEqual({
        dragons: 2,
        barons: 1,
        heralds: 2,
        towers: 5,
        inhibitors: 1,
        soul: false,
      });
    });

    it('timeline com rawData corrompido retorna timeline null sem lancar, e loga warn', async () => {
      const mockReport: PostGameReportDto = {
        matchId: 'matchCorrupt',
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
        id: 'matchCorrupt',
        queueId: 420,
        gameCreation: new Date(),
        gameDuration: 1800,
        gameVersion: '14.13.1234567',
        rawData: {},
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const mockParticipant = {
        id: 'partCorrupt',
        matchId: 'matchCorrupt',
        puuid: 'puuidCorrupt',
        riotAccountId: 'accCorrupt',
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

      const corruptedTimelineRow = {
        id: 'tlCorrupt',
        matchId: 'matchCorrupt',
        rawData: { info: null },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const buildReport = jest.fn().mockResolvedValue(mockReport);
      const findById = jest.fn().mockResolvedValue(mockMatch);
      const findByMatchId = jest.fn().mockResolvedValue([mockParticipant]);
      const findMatchTimelineId = jest.fn().mockResolvedValue(corruptedTimelineRow);
      const warn = jest.fn();

      const service = new DashboardService(
        makeRiotAccountRepository(),
        makeMatchParticipantRepository(undefined, findByMatchId),
        makeRankedEntryRepository(),
        makePostGameReportService(buildReport),
        makeMatchRepository(findById),
        makeMatchTimelineRepository(findMatchTimelineId),
        makeCoachAdviceRepository(),
        makeLoggerService(warn),
      );

      const result = await service.getMatchDetail('matchCorrupt', 'accCorrupt');

      expect(result.timeline).toBeNull();
      expect(warn).toHaveBeenCalled();
    });

    it('retorna campos raiz (gameCreation, gameDurationSeconds, queueLabel) refletindo os dados da partida', async () => {
      const mockReport: PostGameReportDto = {
        matchId: 'matchRoot',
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

      const gameCreationDate = new Date('2024-03-10T08:15:30.000Z');

      const mockMatch = {
        id: 'matchRoot',
        queueId: 440,
        gameCreation: gameCreationDate,
        gameDuration: 2100,
        gameVersion: '14.13.1234567',
        rawData: {},
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const mockParticipant = {
        id: 'partRoot',
        matchId: 'matchRoot',
        puuid: 'puuidRoot',
        riotAccountId: 'accRoot',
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

      const result = await service.getMatchDetail('matchRoot', 'accRoot');

      expect(result.gameCreation).toBe(gameCreationDate.toISOString());
      expect(result.gameDurationSeconds).toBe(2100);
      expect(result.queueLabel).toBe('Ranked Flex');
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

    it('lanca NotFoundException se match nao encontrado na repository', async () => {
      const findById = jest.fn().mockResolvedValue(null);

      const service = new DashboardService(
        makeRiotAccountRepository(),
        makeMatchParticipantRepository(),
        makeRankedEntryRepository(),
        makePostGameReportService(),
        makeMatchRepository(findById),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      await expect(service.getMatchDetail('matchNotFound', 'acc1')).rejects.toThrow(
        new NotFoundException('Partida não encontrada: matchNotFound'),
      );
    });

    it('lanca NotFoundException se participante nao encontrado na partida', async () => {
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
      };

      const mockParticipant = {
        id: 'part1',
        matchId: 'match1',
        puuid: 'puuid1',
        riotAccountId: 'accOther',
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

      const findById = jest.fn().mockResolvedValue(mockMatch);
      const findByMatchId = jest.fn().mockResolvedValue([mockParticipant]);

      const service = new DashboardService(
        makeRiotAccountRepository(),
        makeMatchParticipantRepository(undefined, findByMatchId),
        makeRankedEntryRepository(),
        makePostGameReportService(),
        makeMatchRepository(findById),
        makeMatchTimelineRepository(),
        makeCoachAdviceRepository(),
        makeLoggerService(),
      );

      await expect(service.getMatchDetail('match1', 'accNotInMatch')).rejects.toThrow(
        new NotFoundException('Participante não encontrado na partida: accNotInMatch'),
      );
    });
  });
});
