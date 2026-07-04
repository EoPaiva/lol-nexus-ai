import {
  computeKda,
  computeCsPerMin,
  computeGoldPerMin,
  computeKillParticipation,
  computeTrend,
} from './statistics-engine';

describe('StatisticsEngine', () => {
  describe('computeKda', () => {
    it('should calculate KDA with kills, deaths, and assists', () => {
      const kda = computeKda(5, 2, 3);
      expect(kda).toBe((5 + 3) / 2); // 4
    });

    it('should use Math.max(deaths, 1) to avoid division by zero', () => {
      const kda = computeKda(5, 0, 3);
      expect(kda).toBe((5 + 3) / 1); // 8
    });

    it('should handle 0 kills, 0 deaths, 0 assists', () => {
      const kda = computeKda(0, 0, 0);
      expect(kda).toBe(0);
    });

    it('should handle perfect KDA (no deaths)', () => {
      const kda = computeKda(10, 0, 5);
      expect(kda).toBe(15);
    });
  });

  describe('computeCsPerMin', () => {
    it('should calculate CS per minute from total CS and duration', () => {
      // 120 CS in 60 seconds (1 minute) = 120 CS/min
      const csPerMin = computeCsPerMin(120, 60);
      expect(csPerMin).toBe(120);
    });

    it('should calculate CS per minute for 2 minutes duration', () => {
      // 240 CS in 120 seconds (2 minutes) = 120 CS/min
      const csPerMin = computeCsPerMin(240, 120);
      expect(csPerMin).toBe(120);
    });

    it('should calculate CS per minute for partial minutes', () => {
      // 100 CS in 30 seconds (0.5 minutes) = 200 CS/min
      const csPerMin = computeCsPerMin(100, 30);
      expect(csPerMin).toBe(200);
    });

    it('should handle 0 CS', () => {
      const csPerMin = computeCsPerMin(0, 60);
      expect(csPerMin).toBe(0);
    });
  });

  describe('computeGoldPerMin', () => {
    it('should calculate gold per minute from total gold and duration', () => {
      // 15000 gold in 60 seconds (1 minute) = 15000 gold/min
      const goldPerMin = computeGoldPerMin(15000, 60);
      expect(goldPerMin).toBe(15000);
    });

    it('should calculate gold per minute for 2 minutes duration', () => {
      // 30000 gold in 120 seconds (2 minutes) = 15000 gold/min
      const goldPerMin = computeGoldPerMin(30000, 120);
      expect(goldPerMin).toBe(15000);
    });

    it('should calculate gold per minute for partial minutes', () => {
      // 7500 gold in 30 seconds (0.5 minutes) = 15000 gold/min
      const goldPerMin = computeGoldPerMin(7500, 30);
      expect(goldPerMin).toBe(15000);
    });

    it('should handle 0 gold', () => {
      const goldPerMin = computeGoldPerMin(0, 60);
      expect(goldPerMin).toBe(0);
    });
  });

  describe('computeKillParticipation', () => {
    it('should calculate kill participation correctly', () => {
      // Player has 5 kills + 3 assists = 8 kill participation
      // Team has 20 kills total
      // KP = 8/20 = 0.4 (40%)
      const kp = computeKillParticipation(5, 3, 20);
      expect(kp).toBe(0.4);
    });

    it('should return 0 when team kills is 0 (not NaN)', () => {
      const kp = computeKillParticipation(5, 3, 0);
      expect(kp).toBe(0);
      expect(Number.isNaN(kp)).toBe(false);
    });

    it('should handle 100% kill participation', () => {
      const kp = computeKillParticipation(10, 0, 10);
      expect(kp).toBe(1);
    });

    it('should handle 0 kills and assists', () => {
      const kp = computeKillParticipation(0, 0, 20);
      expect(kp).toBe(0);
    });
  });

  describe('computeTrend', () => {
    it('should return "up" when deltaRatio > 0.05', () => {
      // current = 105, average = 100
      // deltaRatio = (105 - 100) / 100 = 0.05 (should be "stable")
      // Let's use 106: (106 - 100) / 100 = 0.06 > 0.05 → "up"
      const trend = computeTrend(106, 100);
      expect(trend).toBe('up');
    });

    it('should return "down" when deltaRatio < -0.05', () => {
      // current = 94, average = 100
      // deltaRatio = (94 - 100) / 100 = -0.06 < -0.05 → "down"
      const trend = computeTrend(94, 100);
      expect(trend).toBe('down');
    });

    it('should return "stable" when deltaRatio is between -0.05 and 0.05', () => {
      // current = 103, average = 100
      // deltaRatio = (103 - 100) / 100 = 0.03 (within range) → "stable"
      const trend = computeTrend(103, 100);
      expect(trend).toBe('stable');
    });

    it('should return "stable" when deltaRatio is exactly 0.05', () => {
      // current = 105, average = 100
      // deltaRatio = 0.05 (not > 0.05) → "stable"
      const trend = computeTrend(105, 100);
      expect(trend).toBe('stable');
    });

    it('should return "stable" when deltaRatio is exactly -0.05', () => {
      // current = 95, average = 100
      // deltaRatio = -0.05 (not < -0.05) → "stable"
      const trend = computeTrend(95, 100);
      expect(trend).toBe('stable');
    });

    it('should return "stable" when average is 0 and current is 0', () => {
      const trend = computeTrend(0, 0);
      expect(trend).toBe('stable');
    });

    it('should return "up" when average is 0 and current > 0', () => {
      const trend = computeTrend(5, 0);
      expect(trend).toBe('up');
    });
  });
});
