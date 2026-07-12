import { NotFoundException } from '@nestjs/common';
import type { RiotAccount, RankedEntry } from '@prisma/client';
import { DashboardService } from './dashboard.service';
import type { RiotAccountRepository } from '../riot-accounts/riot-account.repository';
import type { MatchParticipantRepository } from '../match-participants/match-participant.repository';
import type { RankedEntryRepository } from '../ranked-entries/ranked-entry.repository';
import type { PostGameReportService } from '../post-game-report/post-game-report.service';
import type { LoggerService } from '../logger/logger.service';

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
  ): MatchParticipantRepository =>
    ({
      findHistoryByRiotAccountId: findHistoryByRiotAccountId ?? jest.fn(),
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
});
