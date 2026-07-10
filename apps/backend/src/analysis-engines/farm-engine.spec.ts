import { TimelineParticipantFrame } from './raw-match.types';
import {
  buildCsCurve,
  computeCsDiffAtMinute,
  computeLaneJungleSplit,
} from './farm-engine';
import { computeCsPerMin } from '../statistics/statistics-engine';

describe('FarmEngine', () => {
  describe('computeLaneJungleSplit', () => {
    it('should compute lane and jungle CS with jungle as 0 and jungleShare as 0 (not NaN)', () => {
      const result = computeLaneJungleSplit(50, 0);

      expect(result).toEqual({
        laneCs: 50,
        jungleCs: 0,
        jungleShare: 0,
      });
    });

    it('should compute lane and jungle CS with both 0 and jungleShare as 0 (not NaN)', () => {
      const result = computeLaneJungleSplit(0, 0);

      expect(result).toEqual({
        laneCs: 0,
        jungleCs: 0,
        jungleShare: 0,
      });
    });

    it('should compute lane and jungle CS with exact proportion', () => {
      const result = computeLaneJungleSplit(100, 50);

      expect(result).toEqual({
        laneCs: 100,
        jungleCs: 50,
        jungleShare: 50 / 150, // 0.333...
      });
    });

    it('should handle lane only (jungle 0)', () => {
      const result = computeLaneJungleSplit(75, 0);

      expect(result).toEqual({
        laneCs: 75,
        jungleCs: 0,
        jungleShare: 0,
      });
    });

    it('should handle jungle only (lane 0)', () => {
      const result = computeLaneJungleSplit(0, 25);

      expect(result).toEqual({
        laneCs: 0,
        jungleCs: 25,
        jungleShare: 1,
      });
    });

    it('should handle large numbers', () => {
      const result = computeLaneJungleSplit(1000, 200);

      expect(result.laneCs).toBe(1000);
      expect(result.jungleCs).toBe(200);
      expect(result.jungleShare).toBeCloseTo(200 / 1200, 5);
    });
  });

  describe('buildCsCurve', () => {
    it('should build CS curve from frames and timestamps with 1:1 zip', () => {
      const frames: TimelineParticipantFrame[] = [
        {
          participantId: 1,
          totalGold: 500,
          currentGold: 200,
          level: 1,
          xp: 100,
          minionsKilled: 5,
          jungleMinionsKilled: 0,
          position: { x: 0, y: 0 },
        },
        {
          participantId: 1,
          totalGold: 1200,
          currentGold: 400,
          level: 3,
          xp: 500,
          minionsKilled: 20,
          jungleMinionsKilled: 2,
          position: { x: 100, y: 100 },
        },
      ];
      const timestamps = [60_000, 120_000];

      const result = buildCsCurve(frames, timestamps);

      expect(result).toEqual([
        {
          timestamp: 60_000,
          cs: 5, // 5 + 0
        },
        {
          timestamp: 120_000,
          cs: 22, // 20 + 2
        },
      ]);
    });

    it('should handle single frame and timestamp', () => {
      const frames: TimelineParticipantFrame[] = [
        {
          participantId: 1,
          totalGold: 1000,
          currentGold: 300,
          level: 2,
          xp: 300,
          minionsKilled: 15,
          jungleMinionsKilled: 1,
          position: { x: 50, y: 50 },
        },
      ];
      const timestamps = [60_000];

      const result = buildCsCurve(frames, timestamps);

      expect(result).toEqual([
        {
          timestamp: 60_000,
          cs: 16, // 15 + 1
        },
      ]);
    });

    it('should handle multiple frames in correct order', () => {
      const frames: TimelineParticipantFrame[] = [
        {
          participantId: 1,
          totalGold: 300,
          currentGold: 100,
          level: 1,
          xp: 50,
          minionsKilled: 3,
          jungleMinionsKilled: 0,
          position: null,
        },
        {
          participantId: 1,
          totalGold: 800,
          currentGold: 250,
          level: 2,
          xp: 200,
          minionsKilled: 10,
          jungleMinionsKilled: 1,
          position: { x: 0, y: 0 },
        },
        {
          participantId: 1,
          totalGold: 1500,
          currentGold: 500,
          level: 4,
          xp: 800,
          minionsKilled: 30,
          jungleMinionsKilled: 3,
          position: { x: 200, y: 200 },
        },
      ];
      const timestamps = [30_000, 90_000, 180_000];

      const result = buildCsCurve(frames, timestamps);

      expect(result).toHaveLength(3);
      expect(result[0]).toEqual({
        timestamp: 30_000,
        cs: 3, // 3 + 0
      });
      expect(result[1]).toEqual({
        timestamp: 90_000,
        cs: 11, // 10 + 1
      });
      expect(result[2]).toEqual({
        timestamp: 180_000,
        cs: 33, // 30 + 3
      });
    });

    it('should sum minionsKilled and jungleMinionsKilled correctly', () => {
      const frames: TimelineParticipantFrame[] = [
        {
          participantId: 1,
          totalGold: 500,
          currentGold: 100,
          level: 1,
          xp: 50,
          minionsKilled: 25,
          jungleMinionsKilled: 10,
          position: { x: 0, y: 0 },
        },
      ];
      const timestamps = [60_000];

      const result = buildCsCurve(frames, timestamps);

      expect(result[0].cs).toBe(35); // 25 + 10
    });

    it('should handle frames with 0 minions', () => {
      const frames: TimelineParticipantFrame[] = [
        {
          participantId: 1,
          totalGold: 0,
          currentGold: 0,
          level: 1,
          xp: 0,
          minionsKilled: 0,
          jungleMinionsKilled: 0,
          position: null,
        },
      ];
      const timestamps = [0];

      const result = buildCsCurve(frames, timestamps);

      expect(result[0].cs).toBe(0);
    });
  });

  describe('computeCsDiffAtMinute', () => {
    it('should return null when no frame exists at or before the minute in either curve', () => {
      const selfCurve = [{ timestamp: 120_000, cs: 25 }];
      const opponentCurve = [{ timestamp: 120_000, cs: 23 }];
      const minuteMs = 60_000; // Before any frame exists

      const result = computeCsDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBeNull();
    });

    it('should return null when only self curve has a frame at the minute', () => {
      const selfCurve = [{ timestamp: 60_000, cs: 15 }];
      const opponentCurve = [{ timestamp: 120_000, cs: 14 }];
      const minuteMs = 60_000;

      const result = computeCsDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBeNull();
    });

    it('should return null when only opponent curve has a frame at the minute', () => {
      const selfCurve = [{ timestamp: 120_000, cs: 25 }];
      const opponentCurve = [{ timestamp: 60_000, cs: 14 }];
      const minuteMs = 60_000;

      const result = computeCsDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBeNull();
    });

    it('should return exact CS diff when both curves have frame at exact minute', () => {
      const selfCurve = [{ timestamp: 60_000, cs: 20 }];
      const opponentCurve = [{ timestamp: 60_000, cs: 18 }];
      const minuteMs = 60_000;

      const result = computeCsDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBe(2); // 20 - 18
    });

    it('should use the closest frame without exceeding the minute', () => {
      const selfCurve = [
        { timestamp: 30_000, cs: 10 },
        { timestamp: 60_000, cs: 20 },
        { timestamp: 120_000, cs: 40 },
      ];
      const opponentCurve = [
        { timestamp: 30_000, cs: 8 },
        { timestamp: 90_000, cs: 35 },
      ];
      const minuteMs = 75_000; // Between 60k and 120k for self, between 30k (closest) and 90k for opponent

      const result = computeCsDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBe(12); // 20 - 8 (closest frames <= 75_000 in each curve)
    });

    it('should handle negative CS diff', () => {
      const selfCurve = [{ timestamp: 60_000, cs: 12 }];
      const opponentCurve = [{ timestamp: 60_000, cs: 18 }];
      const minuteMs = 60_000;

      const result = computeCsDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBe(-6); // 12 - 18
    });

    it('should handle zero CS diff', () => {
      const selfCurve = [{ timestamp: 60_000, cs: 15 }];
      const opponentCurve = [{ timestamp: 60_000, cs: 15 }];
      const minuteMs = 60_000;

      const result = computeCsDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBe(0);
    });

    it('should use frame closest without exceeding when both curves have multiple frames', () => {
      const selfCurve = [
        { timestamp: 60_000, cs: 12 },
        { timestamp: 120_000, cs: 25 },
        { timestamp: 180_000, cs: 40 },
      ];
      const opponentCurve = [
        { timestamp: 60_000, cs: 10 },
        { timestamp: 120_000, cs: 24 },
        { timestamp: 180_000, cs: 39 },
      ];
      const minuteMs = 150_000; // Between 120k and 180k

      const result = computeCsDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBe(1); // 25 - 24
    });

    it('should handle large CS values', () => {
      const selfCurve = [{ timestamp: 1800_000, cs: 350 }];
      const opponentCurve = [{ timestamp: 1800_000, cs: 320 }];
      const minuteMs = 1800_000;

      const result = computeCsDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBe(30);
    });

    it('should handle empty curves and return null', () => {
      const selfCurve: Array<{ timestamp: number; cs: number }> = [];
      const opponentCurve: Array<{ timestamp: number; cs: number }> = [];
      const minuteMs = 60_000;

      const result = computeCsDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBeNull();
    });
  });

  describe('computeCsPerMin import from StatisticsEngine', () => {
    it('should use computeCsPerMin from StatisticsEngine without duplication', () => {
      // Verify that computeCsPerMin is correctly imported and works
      const cs = 300;
      const gameDurationSeconds = 1800; // 30 minutes

      const result = computeCsPerMin(cs, gameDurationSeconds);

      expect(result).toBe(10); // 300 / (1800 / 60) = 300 / 30 = 10
    });

    it('should compute CS per minute correctly for varied durations', () => {
      expect(computeCsPerMin(180, 600)).toBe(18); // 180 / (600 / 60) = 180 / 10 = 18
      expect(computeCsPerMin(100, 300)).toBe(20); // 100 / (300 / 60) = 100 / 5 = 20
      expect(computeCsPerMin(0, 1200)).toBe(0); // 0 / (1200 / 60) = 0
    });
  });
});
