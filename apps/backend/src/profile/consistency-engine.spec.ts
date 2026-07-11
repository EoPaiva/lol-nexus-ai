import { computeConsistencyIndex } from './consistency-engine';
import type { MatchHistoryEntry } from './profile.types';

describe('ConsistencyEngine', () => {
  // Helper to create mock match entries
  const createMatch = (
    kills: number,
    deaths: number,
    assists: number,
    cs: number,
    goldEarned: number,
    visionScore: number,
    teamKills: number,
    gameDuration: number = 1800, // 30 minutes default
  ): MatchHistoryEntry => ({
    matchId: `match-${Math.random()}`,
    queueId: 420,
    gameDuration,
    gameCreation: new Date(),
    championId: 1,
    championName: 'Test Champion',
    lane: 'MIDDLE',
    win: true,
    kills,
    deaths,
    assists,
    cs,
    goldEarned,
    visionScore,
    teamKills,
  });

  describe('Below minimum matches threshold', () => {
    it('should return hasEnoughData: false and index: null with 4 matches', () => {
      const entries: MatchHistoryEntry[] = [
        createMatch(5, 2, 10, 300, 9000, 30, 20),
        createMatch(5, 2, 10, 300, 9000, 30, 20),
        createMatch(5, 2, 10, 300, 9000, 30, 20),
        createMatch(5, 2, 10, 300, 9000, 30, 20),
      ];

      const result = computeConsistencyIndex(entries);

      expect(result.hasEnoughData).toBe(false);
      expect(result.index).toBeNull();
    });
  });

  describe('Exactly at minimum matches threshold', () => {
    it('should return hasEnoughData: true with exactly 5 matches', () => {
      const entries: MatchHistoryEntry[] = [
        createMatch(5, 2, 10, 300, 9000, 30, 20),
        createMatch(5, 2, 10, 300, 9000, 30, 20),
        createMatch(5, 2, 10, 300, 9000, 30, 20),
        createMatch(5, 2, 10, 300, 9000, 30, 20),
        createMatch(5, 2, 10, 300, 9000, 30, 20),
      ];

      const result = computeConsistencyIndex(entries);

      expect(result.hasEnoughData).toBe(true);
      expect(result.index).not.toBeNull();
      expect(typeof result.index).toBe('number');
    });
  });

  describe('Identical metrics across matches', () => {
    it('should return index near 100 when all metrics are identical across 5 matches', () => {
      // All matches have identical performance metrics
      const entries: MatchHistoryEntry[] = [
        createMatch(6, 2, 9, 300, 9000, 30, 20), // KDA: (6+9)/(2) = 7.5, CS/min: 10, Gold/min: 300, Vision/min: 1, KP: 15/20 = 0.75
        createMatch(6, 2, 9, 300, 9000, 30, 20),
        createMatch(6, 2, 9, 300, 9000, 30, 20),
        createMatch(6, 2, 9, 300, 9000, 30, 20),
        createMatch(6, 2, 9, 300, 9000, 30, 20),
      ];

      const result = computeConsistencyIndex(entries);

      expect(result.hasEnoughData).toBe(true);
      expect(result.index).not.toBeNull();
      // When CV is 0 for all metrics, avgCv should be 0, so index should be 100
      expect(result.index).toBe(100);
    });
  });

  describe('Highly variable metrics across matches', () => {
    it('should return a lower index when metrics vary significantly compared to identical case', () => {
      // Test with identical metrics first
      const identicalEntries: MatchHistoryEntry[] = [
        createMatch(6, 2, 9, 300, 9000, 30, 20),
        createMatch(6, 2, 9, 300, 9000, 30, 20),
        createMatch(6, 2, 9, 300, 9000, 30, 20),
        createMatch(6, 2, 9, 300, 9000, 30, 20),
        createMatch(6, 2, 9, 300, 9000, 30, 20),
      ];

      const identicalResult = computeConsistencyIndex(identicalEntries);

      // Test with highly variable metrics
      const variableEntries: MatchHistoryEntry[] = [
        createMatch(15, 1, 8, 400, 12000, 40, 30), // High KDA, high CS, high gold, high vision, high KP
        createMatch(2, 5, 2, 200, 6000, 10, 30),   // Low KDA, low CS, low gold, low vision, low KP
        createMatch(15, 1, 8, 400, 12000, 40, 30),
        createMatch(2, 5, 2, 200, 6000, 10, 30),
        createMatch(8, 3, 5, 300, 9000, 25, 30),   // Medium values
      ];

      const variableResult = computeConsistencyIndex(variableEntries);

      // Both should have enough data
      expect(identicalResult.hasEnoughData).toBe(true);
      expect(variableResult.hasEnoughData).toBe(true);
      expect(identicalResult.index).not.toBeNull();
      expect(variableResult.index).not.toBeNull();

      // Variable result should be visibly lower than identical result
      expect(variableResult.index!).toBeLessThan(identicalResult.index!);
      // Verify there's a meaningful difference (should be quite significant)
      expect(identicalResult.index! - variableResult.index!).toBeGreaterThan(10);
    });
  });
});
