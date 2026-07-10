import { buildCoachContext, CoachContext } from './context-builder';
import { PostGameReportDto } from '../post-game-report/post-game-report.dto';
import { ComparisonResult } from '../statistics/historical-comparison.service';

describe('ContextBuilder', () => {
  describe('buildCoachContext', () => {
    const mockComparisonResult: ComparisonResult = {
      sampleSize: 10,
      kda: { average: 3.2, trend: 'up' },
      csPerMin: { average: 6.5, trend: 'stable' },
      goldPerMin: { average: 450, trend: 'down' },
      visionScore: { average: 25, trend: 'up' },
    };

    const mockReport: PostGameReportDto = {
      matchId: 'match-123',
      win: true,
      championName: 'Ahri',
      summonerName: 'uPaiva#BR1',
      profileIconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.10.1/img/profileicon/588.png',
      kills: 8,
      deaths: 2,
      assists: 12,
      kda: 10,
      csPerMin: 7.2,
      goldPerMin: 480,
      visionScore: 28,
      killParticipation: 0.75,
      largestKillingSpree: 4,
      comparison: mockComparisonResult,
    };

    const gameVersion = '14.10.1';
    const recentSummaries = [
      'Partida anterior: bom farm, mortes evitáveis.',
      'Duas partidas atrás: dominância total.',
    ];

    it('should map all fields from PostGameReportDto to CoachContext', () => {
      const context = buildCoachContext(mockReport, gameVersion, recentSummaries);

      expect(context).toEqual<CoachContext>({
        championName: 'Ahri',
        gameVersion: '14.10.1',
        win: true,
        kills: 8,
        deaths: 2,
        assists: 12,
        kda: 10,
        csPerMin: 7.2,
        goldPerMin: 480,
        visionScore: 28,
        killParticipation: 0.75,
        comparison: mockComparisonResult,
        recentSummaries: [
          'Partida anterior: bom farm, mortes evitáveis.',
          'Duas partidas atrás: dominância total.',
        ],
      });
    });

    it('should handle null comparison (first match, no history)', () => {
      const reportWithoutComparison: PostGameReportDto = {
        ...mockReport,
        comparison: null,
      };

      const context = buildCoachContext(reportWithoutComparison, gameVersion, recentSummaries);

      expect(context.comparison).toBeNull();
      expect(context.championName).toBe('Ahri');
      expect(context.gameVersion).toBe('14.10.1');
      expect(context.recentSummaries).toEqual(recentSummaries);
    });

    it('should handle empty recentSummaries array', () => {
      const context = buildCoachContext(mockReport, gameVersion, []);

      expect(context.recentSummaries).toEqual([]);
      expect(context.recentSummaries.length).toBe(0);
    });

    it('should preserve all numeric values without transformation', () => {
      const context = buildCoachContext(mockReport, gameVersion, recentSummaries);

      expect(context.kills).toBe(8);
      expect(context.deaths).toBe(2);
      expect(context.assists).toBe(12);
      expect(context.kda).toBe(10);
      expect(context.csPerMin).toBe(7.2);
      expect(context.goldPerMin).toBe(480);
      expect(context.visionScore).toBe(28);
      expect(context.killParticipation).toBe(0.75);
    });

    it('should preserve boolean win value', () => {
      const winContext = buildCoachContext(mockReport, gameVersion, recentSummaries);
      expect(winContext.win).toBe(true);

      const lossReport: PostGameReportDto = {
        ...mockReport,
        win: false,
      };
      const lossContext = buildCoachContext(lossReport, gameVersion, recentSummaries);
      expect(lossContext.win).toBe(false);
    });

    it('should use provided gameVersion parameter regardless of report content', () => {
      const context1 = buildCoachContext(mockReport, '14.10.1', recentSummaries);
      expect(context1.gameVersion).toBe('14.10.1');

      const context2 = buildCoachContext(mockReport, '14.5.0', recentSummaries);
      expect(context2.gameVersion).toBe('14.5.0');
    });

    it('should return a new object, not mutate input', () => {
      const originalReport = { ...mockReport };
      const context = buildCoachContext(mockReport, gameVersion, recentSummaries);

      expect(mockReport).toEqual(originalReport);
      expect(context.championName).toBe(mockReport.championName);
    });
  });
});
