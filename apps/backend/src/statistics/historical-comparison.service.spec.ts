import { HistoricalComparisonService } from './historical-comparison.service';
import { MatchParticipantRepository } from '../match-participants/match-participant.repository';

describe('HistoricalComparisonService', () => {
  let service: HistoricalComparisonService;
  let mockRepo: MatchParticipantRepository;

  beforeEach(() => {
    mockRepo = {
      findRecentByRiotAccountId: jest.fn(),
    } as unknown as MatchParticipantRepository;

    service = new HistoricalComparisonService(mockRepo);
  });

  describe('compare', () => {
    it('should return null when history is empty', async () => {
      (mockRepo.findRecentByRiotAccountId as jest.Mock).mockResolvedValue([]);

      const result = await service.compare('riot123', 'match-current', {
        kda: 3.0,
        csPerMin: 6.0,
        goldPerMin: 350,
        visionScore: 25,
      });

      expect(result).toBeNull();
    });

    it('should calculate averages and trends correctly with 3 historical matches', async () => {
      // Historical matches with concrete values
      // Match 1: kills=1, deaths=2, assists=3, cs=150, goldEarned=7000, gameDuration=1800 (30 min), visionScore=15
      // Match 2: kills=2, deaths=1, assists=4, cs=200, goldEarned=8000, gameDuration=1800, visionScore=20
      // Match 3: kills=3, deaths=3, assists=2, cs=180, goldEarned=7500, gameDuration=1800, visionScore=18
      //
      // Expected averages:
      // kda = ((1+3)/max(2,1) + (2+4)/max(1,1) + (3+2)/max(3,1)) / 3 = (2 + 6 + 5/3) / 3 = (2 + 6 + 1.667) / 3 = 3.222
      // csPerMin = ((150 + 200 + 180) / 3) / (30) = 530 / 90 = 5.889
      // goldPerMin = ((7000 + 8000 + 7500) / 3) / 30 = 7500 / 30 = 250
      // visionScore = (15 + 20 + 18) / 3 = 17.667

      const historicalMatches = [
        {
          id: 'p1',
          matchId: 'match1',
          riotAccountId: 'riot123',
          kills: 1,
          deaths: 2,
          assists: 3,
          cs: 150,
          goldEarned: 7000,
          visionScore: 15,
          totalDamageToChampions: 5000,
          teamId: 100,
          championId: 1,
          championName: 'Aatrox',
          win: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          puuid: 'puuid1',
          lane: 'TOP',
          match: {
            id: 'match1',
            gameCreation: new Date(),
            gameDuration: 1800,
            queueId: 420,
            gameVersion: '14.1',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
          },
        },
        {
          id: 'p2',
          matchId: 'match2',
          riotAccountId: 'riot123',
          kills: 2,
          deaths: 1,
          assists: 4,
          cs: 200,
          goldEarned: 8000,
          visionScore: 20,
          totalDamageToChampions: 6000,
          teamId: 100,
          championId: 1,
          championName: 'Aatrox',
          win: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          puuid: 'puuid1',
          lane: 'TOP',
          match: {
            id: 'match2',
            gameCreation: new Date(),
            gameDuration: 1800,
            queueId: 420,
            gameVersion: '14.1',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
          },
        },
        {
          id: 'p3',
          matchId: 'match3',
          riotAccountId: 'riot123',
          kills: 3,
          deaths: 3,
          assists: 2,
          cs: 180,
          goldEarned: 7500,
          visionScore: 18,
          totalDamageToChampions: 5500,
          teamId: 100,
          championId: 1,
          championName: 'Aatrox',
          win: false,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          puuid: 'puuid1',
          lane: 'TOP',
          match: {
            id: 'match3',
            gameCreation: new Date(),
            gameDuration: 1800,
            queueId: 420,
            gameVersion: '14.1',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
          },
        },
      ] as unknown as Promise<ReturnType<MatchParticipantRepository['findRecentByRiotAccountId']>>;

      (mockRepo.findRecentByRiotAccountId as jest.Mock).mockResolvedValue(
        historicalMatches,
      );

      // Current match stats (significantly above average to trigger 'up' trend)
      const result = await service.compare('riot123', 'match-current', {
        kda: 5.5, // well above average of ~3.22
        csPerMin: 8.0, // above average of ~5.89
        goldPerMin: 350, // above average of 250
        visionScore: 25, // above average of ~17.67
      });

      expect(result).not.toBeNull();
      expect(result!.sampleSize).toBe(3);

      // Check KDA average: (2 + 6 + 5/3) / 3 ≈ 3.222
      expect(result!.kda.average).toBeCloseTo(3.222, 2);
      expect(result!.kda.trend).toBe('up'); // 5.5 is ~70% above 3.222

      // Check CS/min average: 530 / 90 ≈ 5.889
      expect(result!.csPerMin.average).toBeCloseTo(5.889, 2);
      expect(result!.csPerMin.trend).toBe('up'); // 8.0 is ~36% above 5.889

      // Check Gold/min average: 7500 / 30 = 250
      expect(result!.goldPerMin.average).toBe(250);
      expect(result!.goldPerMin.trend).toBe('up'); // 350 is 40% above 250

      // Check Vision Score average: 53 / 3 ≈ 17.667
      expect(result!.visionScore.average).toBeCloseTo(17.667, 2);
      expect(result!.visionScore.trend).toBe('up'); // 25 is ~41% above 17.667
    });

    it('should detect stable trend within ±5% threshold', async () => {
      const historicalMatches = [
        {
          id: 'p1',
          matchId: 'match1',
          riotAccountId: 'riot123',
          kills: 2,
          deaths: 1,
          assists: 3,
          cs: 200,
          goldEarned: 8000,
          visionScore: 20,
          totalDamageToChampions: 6000,
          teamId: 100,
          championId: 1,
          championName: 'Aatrox',
          win: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          puuid: 'puuid1',
          lane: 'TOP',
          match: {
            id: 'match1',
            gameCreation: new Date(),
            gameDuration: 1800,
            queueId: 420,
            gameVersion: '14.1',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
          },
        },
      ] as unknown as Promise<ReturnType<MatchParticipantRepository['findRecentByRiotAccountId']>>;

      (mockRepo.findRecentByRiotAccountId as jest.Mock).mockResolvedValue(
        historicalMatches,
      );

      // kda average = (2 + 3) / 1 = 5.0
      // csPerMin average = 200 / 30 = 6.667
      // goldPerMin average = 8000 / 30 = 266.667
      // visionScore average = 20

      // Current stats within ±5%:
      // kda: 5.0 * 1.04 = 5.2 (within stable)
      // csPerMin: 6.667 * 1.03 = 6.867 (within stable)
      // goldPerMin: 266.667 * 1.02 = 271.999 (within stable)
      // visionScore: 20 * 1.04 = 20.8 (within stable)

      const result = await service.compare('riot123', 'match-current', {
        kda: 5.2,
        csPerMin: 6.867,
        goldPerMin: 271.999,
        visionScore: 20.8,
      });

      expect(result).not.toBeNull();
      expect(result!.kda.trend).toBe('stable');
      expect(result!.csPerMin.trend).toBe('stable');
      expect(result!.goldPerMin.trend).toBe('stable');
      expect(result!.visionScore.trend).toBe('stable');
    });

    it('should detect down trend when current is below -5% of average', async () => {
      const historicalMatches = [
        {
          id: 'p1',
          matchId: 'match1',
          riotAccountId: 'riot123',
          kills: 4,
          deaths: 2,
          assists: 4,
          cs: 200,
          goldEarned: 8000,
          visionScore: 20,
          totalDamageToChampions: 7000,
          teamId: 100,
          championId: 1,
          championName: 'Aatrox',
          win: true,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          puuid: 'puuid1',
          lane: 'TOP',
          match: {
            id: 'match1',
            gameCreation: new Date(),
            gameDuration: 1800,
            queueId: 420,
            gameVersion: '14.1',
            rawData: {},
            createdAt: new Date(),
            updatedAt: new Date(),
            deletedAt: null,
          },
        },
      ] as unknown as Promise<ReturnType<MatchParticipantRepository['findRecentByRiotAccountId']>>;

      (mockRepo.findRecentByRiotAccountId as jest.Mock).mockResolvedValue(
        historicalMatches,
      );

      // kda average = (4 + 4) / 2 = 4.0
      // Current kda: 3.4 is ~15% below, should be 'down'

      const result = await service.compare('riot123', 'match-current', {
        kda: 3.4,
        csPerMin: 6.0,
        goldPerMin: 250,
        visionScore: 18,
      });

      expect(result).not.toBeNull();
      expect(result!.kda.trend).toBe('down');
    });
  });
});
