import { MatchRepository } from '../matches/match.repository';
import { MatchParticipantRepository } from '../match-participants/match-participant.repository';
import { HistoricalComparisonService } from '../statistics/historical-comparison.service';
import { PostGameReportService } from './post-game-report.service';
import { ComparisonResult } from '../statistics/historical-comparison.service';

describe('PostGameReportService', () => {
  const mockMatch = {
    id: 'BR1_123',
    queueId: 420,
    gameCreation: new Date('2026-07-03T10:00:00Z'),
    gameDuration: 1800, // 30 minutes
    gameVersion: '14.13.1',
    rawData: {
      info: {
        participants: [
          {
            puuid: 'puuid_target',
            riotIdGameName: 'uPaiva',
            riotIdTagLine: 'BR1',
            profileIcon: 588,
            largestKillingSpree: 4,
          },
        ],
      },
    },
    createdAt: new Date('2026-07-03T10:30:00Z'),
    updatedAt: new Date('2026-07-03T10:30:00Z'),
    deletedAt: null,
  };

  const makeMatchRepository = (findById?: jest.Mock): MatchRepository =>
    ({
      findById: findById ?? jest.fn(),
    }) as unknown as MatchRepository;

  const makeMatchParticipantRepository = (findByMatchId?: jest.Mock): MatchParticipantRepository =>
    ({
      findByMatchId: findByMatchId ?? jest.fn(),
    }) as unknown as MatchParticipantRepository;

  const makeHistoricalComparisonService = (compare?: jest.Mock): HistoricalComparisonService =>
    ({
      compare: compare ?? jest.fn(),
    }) as unknown as HistoricalComparisonService;

  describe('buildReport', () => {
    it('retorna o DTO completo com todas as estatísticas calculadas (cenário feliz)', async () => {
      const participants = [
        {
          id: 'p1',
          matchId: 'BR1_123',
          riotAccountId: 'acc_target',
          puuid: 'puuid_target',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MID',
          win: true,
          kills: 5,
          deaths: 2,
          assists: 10,
          cs: 250,
          goldEarned: 15000,
          visionScore: 25,
          totalDamageToChampions: 20000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
        {
          id: 'p2',
          matchId: 'BR1_123',
          riotAccountId: 'acc_teammate',
          puuid: 'puuid_teammate',
          championId: 2,
          championName: 'Ahri',
          teamId: 100,
          lane: 'TOP',
          win: true,
          kills: 3,
          deaths: 1,
          assists: 8,
          cs: 280,
          goldEarned: 14000,
          visionScore: 20,
          totalDamageToChampions: 15000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      ];

      const findById = jest.fn().mockResolvedValue(mockMatch);
      const findByMatchId = jest.fn().mockResolvedValue(participants);
      const comparisonResult: ComparisonResult = {
        sampleSize: 3,
        kda: { average: 1.5, trend: 'up' },
        csPerMin: { average: 8.0, trend: 'up' },
        goldPerMin: { average: 450, trend: 'stable' },
        visionScore: { average: 22, trend: 'stable' },
      };
      const compare = jest.fn().mockResolvedValue(comparisonResult);

      const matchRepo = makeMatchRepository(findById);
      const participantRepo = makeMatchParticipantRepository(findByMatchId);
      const comparisonService = makeHistoricalComparisonService(compare);

      const service = new PostGameReportService(matchRepo, participantRepo, comparisonService);

      const result = await service.buildReport('BR1_123', 'acc_target');

      expect(result).toEqual({
        matchId: 'BR1_123',
        win: true,
        championName: 'Annie',
        summonerName: 'uPaiva#BR1',
        profileIconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.13.1/img/profileicon/588.png',
        kills: 5,
        deaths: 2,
        assists: 10,
        kda: (5 + 10) / 2, // 7.5
        csPerMin: 250 / 30, // 8.33
        goldPerMin: 15000 / 30, // 500
        visionScore: 25,
        killParticipation: (5 + 10) / (5 + 3), // 15 / 8 = 1.875
        largestKillingSpree: 4,
        comparison: {
          sampleSize: 3,
          kda: { average: 1.5, trend: 'up' },
          csPerMin: { average: 8.0, trend: 'up' },
          goldPerMin: { average: 450, trend: 'stable' },
          visionScore: { average: 22, trend: 'stable' },
        },
      });

      expect(findById).toHaveBeenCalledWith('BR1_123');
      expect(findByMatchId).toHaveBeenCalledWith('BR1_123');
      expect(compare).toHaveBeenCalledWith('acc_target', 'BR1_123', {
        kda: 7.5,
        csPerMin: 250 / 30,
        goldPerMin: 500,
        visionScore: 25,
      });
    });

    it('passa através comparison: null quando não há histórico', async () => {
      const participants = [
        {
          id: 'p1',
          matchId: 'BR1_123',
          riotAccountId: 'acc_target',
          puuid: 'puuid_target',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MID',
          win: false,
          kills: 2,
          deaths: 5,
          assists: 3,
          cs: 150,
          goldEarned: 10000,
          visionScore: 15,
          totalDamageToChampions: 10000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      ];

      const findById = jest.fn().mockResolvedValue(mockMatch);
      const findByMatchId = jest.fn().mockResolvedValue(participants);
      const compare = jest.fn().mockResolvedValue(null);

      const matchRepo = makeMatchRepository(findById);
      const participantRepo = makeMatchParticipantRepository(findByMatchId);
      const comparisonService = makeHistoricalComparisonService(compare);

      const service = new PostGameReportService(matchRepo, participantRepo, comparisonService);

      const result = await service.buildReport('BR1_123', 'acc_target');

      expect(result.comparison).toBeNull();
      expect(result.win).toBe(false);
    });

    it('calcula teamKills filtrando apenas participantes do mesmo teamId', async () => {
      const participants = [
        // Team 100 (target's team)
        {
          id: 'p1',
          matchId: 'BR1_123',
          riotAccountId: 'acc_target',
          puuid: 'puuid_target',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MID',
          win: true,
          kills: 5,
          deaths: 2,
          assists: 10,
          cs: 250,
          goldEarned: 15000,
          visionScore: 25,
          totalDamageToChampions: 20000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
        {
          id: 'p2',
          matchId: 'BR1_123',
          riotAccountId: 'acc_t2',
          puuid: 'puuid_t2',
          championId: 2,
          championName: 'Ahri',
          teamId: 100,
          lane: 'TOP',
          win: true,
          kills: 3,
          deaths: 1,
          assists: 8,
          cs: 280,
          goldEarned: 14000,
          visionScore: 20,
          totalDamageToChampions: 15000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
        {
          id: 'p3',
          matchId: 'BR1_123',
          riotAccountId: 'acc_t3',
          puuid: 'puuid_t3',
          championId: 3,
          championName: 'Ashe',
          teamId: 100,
          lane: 'ADC',
          win: true,
          kills: 4,
          deaths: 3,
          assists: 5,
          cs: 300,
          goldEarned: 16000,
          visionScore: 18,
          totalDamageToChampions: 18000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
        // Team 200 (enemy)
        {
          id: 'p4',
          matchId: 'BR1_123',
          riotAccountId: 'acc_enemy1',
          puuid: 'puuid_enemy1',
          championId: 4,
          championName: 'Blitzcrank',
          teamId: 200,
          lane: 'SUPPORT',
          win: false,
          kills: 1,
          deaths: 4,
          assists: 2,
          cs: 50,
          goldEarned: 8000,
          visionScore: 30,
          totalDamageToChampions: 12000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
        {
          id: 'p5',
          matchId: 'BR1_123',
          riotAccountId: 'acc_enemy2',
          puuid: 'puuid_enemy2',
          championId: 5,
          championName: 'Caitlyn',
          teamId: 200,
          lane: 'ADC',
          win: false,
          kills: 2,
          deaths: 5,
          assists: 1,
          cs: 200,
          goldEarned: 11000,
          visionScore: 12,
          totalDamageToChampions: 16000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      ];

      const findById = jest.fn().mockResolvedValue(mockMatch);
      const findByMatchId = jest.fn().mockResolvedValue(participants);
      const compare = jest.fn().mockResolvedValue(null);

      const matchRepo = makeMatchRepository(findById);
      const participantRepo = makeMatchParticipantRepository(findByMatchId);
      const comparisonService = makeHistoricalComparisonService(compare);

      const service = new PostGameReportService(matchRepo, participantRepo, comparisonService);

      const result = await service.buildReport('BR1_123', 'acc_target');

      // Team 100 kills: 5 + 3 + 4 = 12 (should NOT include enemy kills: 1 + 2 = 3)
      const expectedTeamKills = 12;
      const expectedKP = (5 + 10) / expectedTeamKills; // 15 / 12 = 1.25

      expect(result.killParticipation).toBe(expectedKP);
    });

    it('lança erro quando match não é encontrado', async () => {
      const findById = jest.fn().mockResolvedValue(null);
      const findByMatchId = jest.fn();
      const compare = jest.fn();

      const matchRepo = makeMatchRepository(findById);
      const participantRepo = makeMatchParticipantRepository(findByMatchId);
      const comparisonService = makeHistoricalComparisonService(compare);

      const service = new PostGameReportService(matchRepo, participantRepo, comparisonService);

      await expect(service.buildReport('BR1_999', 'acc_target')).rejects.toThrow(
        'Match not found: BR1_999',
      );

      expect(findById).toHaveBeenCalledWith('BR1_999');
    });

    it('lança erro quando participante não é encontrado na partida', async () => {
      const participants = [
        {
          id: 'p1',
          matchId: 'BR1_123',
          riotAccountId: 'acc_other',
          puuid: 'puuid_other',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MID',
          win: true,
          kills: 5,
          deaths: 2,
          assists: 10,
          cs: 250,
          goldEarned: 15000,
          visionScore: 25,
          totalDamageToChampions: 20000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      ];

      const findById = jest.fn().mockResolvedValue(mockMatch);
      const findByMatchId = jest.fn().mockResolvedValue(participants);
      const compare = jest.fn();

      const matchRepo = makeMatchRepository(findById);
      const participantRepo = makeMatchParticipantRepository(findByMatchId);
      const comparisonService = makeHistoricalComparisonService(compare);

      const service = new PostGameReportService(matchRepo, participantRepo, comparisonService);

      await expect(service.buildReport('BR1_123', 'acc_target')).rejects.toThrow(
        'Participant not found for riotAccountId acc_target in match BR1_123',
      );

      expect(findById).toHaveBeenCalledWith('BR1_123');
      expect(findByMatchId).toHaveBeenCalledWith('BR1_123');
    });

    it('usa só o gameName (sem #tagLine) quando riotIdTagLine estiver vazio', async () => {
      const matchWithoutTagLine = {
        ...mockMatch,
        rawData: {
          info: {
            participants: [
              { puuid: 'puuid_target', riotIdGameName: 'SoloName', riotIdTagLine: '', profileIcon: 12, largestKillingSpree: 0 },
            ],
          },
        },
      };
      const participants = [
        {
          id: 'p1',
          matchId: 'BR1_123',
          riotAccountId: 'acc_target',
          puuid: 'puuid_target',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MID',
          win: true,
          kills: 5,
          deaths: 2,
          assists: 10,
          cs: 250,
          goldEarned: 15000,
          visionScore: 25,
          totalDamageToChampions: 20000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      ];

      const findById = jest.fn().mockResolvedValue(matchWithoutTagLine);
      const findByMatchId = jest.fn().mockResolvedValue(participants);
      const compare = jest.fn().mockResolvedValue(null);

      const matchRepo = makeMatchRepository(findById);
      const participantRepo = makeMatchParticipantRepository(findByMatchId);
      const comparisonService = makeHistoricalComparisonService(compare);

      const service = new PostGameReportService(matchRepo, participantRepo, comparisonService);

      const result = await service.buildReport('BR1_123', 'acc_target');

      expect(result.summonerName).toBe('SoloName');
      expect(result.largestKillingSpree).toBe(0);
    });

    it('monta o profileIconUrl no formato major.minor.1 do Data Dragon a partir do gameVersion de 4 segmentos', async () => {
      const matchWithFourSegmentVersion = {
        ...mockMatch,
        gameVersion: '14.13.586.9876',
        rawData: {
          info: {
            participants: [
              { puuid: 'puuid_target', riotIdGameName: 'uPaiva', riotIdTagLine: 'BR1', profileIcon: 4567, largestKillingSpree: 7 },
            ],
          },
        },
      };
      const participants = [
        {
          id: 'p1',
          matchId: 'BR1_123',
          riotAccountId: 'acc_target',
          puuid: 'puuid_target',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MID',
          win: true,
          kills: 5,
          deaths: 2,
          assists: 10,
          cs: 250,
          goldEarned: 15000,
          visionScore: 25,
          totalDamageToChampions: 20000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      ];

      const findById = jest.fn().mockResolvedValue(matchWithFourSegmentVersion);
      const findByMatchId = jest.fn().mockResolvedValue(participants);
      const compare = jest.fn().mockResolvedValue(null);

      const matchRepo = makeMatchRepository(findById);
      const participantRepo = makeMatchParticipantRepository(findByMatchId);
      const comparisonService = makeHistoricalComparisonService(compare);

      const service = new PostGameReportService(matchRepo, participantRepo, comparisonService);

      const result = await service.buildReport('BR1_123', 'acc_target');

      expect(result.profileIconUrl).toBe(
        'https://ddragon.leagueoflegends.com/cdn/14.13.1/img/profileicon/4567.png',
      );
      expect(result.largestKillingSpree).toBe(7);
    });

    it('lança erro quando o puuid não é encontrado nos dados brutos da partida', async () => {
      const matchWithoutParticipant = {
        ...mockMatch,
        rawData: { info: { participants: [] } },
      };
      const participants = [
        {
          id: 'p1',
          matchId: 'BR1_123',
          riotAccountId: 'acc_target',
          puuid: 'puuid_target',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          lane: 'MID',
          win: true,
          kills: 5,
          deaths: 2,
          assists: 10,
          cs: 250,
          goldEarned: 15000,
          visionScore: 25,
          totalDamageToChampions: 20000,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      ];

      const findById = jest.fn().mockResolvedValue(matchWithoutParticipant);
      const findByMatchId = jest.fn().mockResolvedValue(participants);
      const compare = jest.fn().mockResolvedValue(null);

      const matchRepo = makeMatchRepository(findById);
      const participantRepo = makeMatchParticipantRepository(findByMatchId);
      const comparisonService = makeHistoricalComparisonService(compare);

      const service = new PostGameReportService(matchRepo, participantRepo, comparisonService);

      await expect(service.buildReport('BR1_123', 'acc_target')).rejects.toThrow(
        'Participant with puuid puuid_target not found in raw match data',
      );
    });
  });
});
