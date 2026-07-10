import { TimelineParticipantFrame } from './raw-match.types';
import {
  buildGoldCurve,
  computeGoldDiffAtMinute,
  detectPowerSpikes,
  GoldCurvePoint,
  POWER_SPIKE_GOLD_DELTA_THRESHOLD,
} from './gold-engine';

describe('GoldEngine', () => {
  describe('buildGoldCurve', () => {
    it('should build gold curve from frames and timestamps with 1:1 zip', () => {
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

      const result = buildGoldCurve(frames, timestamps);

      expect(result).toEqual([
        {
          timestamp: 60_000,
          totalGold: 500,
          xp: 100,
          level: 1,
        },
        {
          timestamp: 120_000,
          totalGold: 1200,
          xp: 500,
          level: 3,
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

      const result = buildGoldCurve(frames, timestamps);

      expect(result).toEqual([
        {
          timestamp: 60_000,
          totalGold: 1000,
          xp: 300,
          level: 2,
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

      const result = buildGoldCurve(frames, timestamps);

      expect(result).toHaveLength(3);
      expect(result[0]).toEqual({
        timestamp: 30_000,
        totalGold: 300,
        xp: 50,
        level: 1,
      });
      expect(result[1]).toEqual({
        timestamp: 90_000,
        totalGold: 800,
        xp: 200,
        level: 2,
      });
      expect(result[2]).toEqual({
        timestamp: 180_000,
        totalGold: 1500,
        xp: 800,
        level: 4,
      });
    });
  });

  describe('computeGoldDiffAtMinute', () => {
    it('should return null when no frame exists at or before the minute in either curve', () => {
      const selfCurve: GoldCurvePoint[] = [
        { timestamp: 120_000, totalGold: 1000, xp: 200, level: 2 },
      ];
      const opponentCurve: GoldCurvePoint[] = [
        { timestamp: 120_000, totalGold: 900, xp: 180, level: 2 },
      ];
      const minuteMs = 60_000; // Before any frame exists

      const result = computeGoldDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBeNull();
    });

    it('should return null when only self curve has a frame at the minute', () => {
      const selfCurve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 500, xp: 100, level: 1 },
      ];
      const opponentCurve: GoldCurvePoint[] = [
        { timestamp: 120_000, totalGold: 900, xp: 180, level: 2 },
      ];
      const minuteMs = 60_000;

      const result = computeGoldDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBeNull();
    });

    it('should return null when only opponent curve has a frame at the minute', () => {
      const selfCurve: GoldCurvePoint[] = [
        { timestamp: 120_000, totalGold: 1000, xp: 200, level: 2 },
      ];
      const opponentCurve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 500, xp: 100, level: 1 },
      ];
      const minuteMs = 60_000;

      const result = computeGoldDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBeNull();
    });

    it('should return exact gold diff when both curves have frame at exact minute', () => {
      const selfCurve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 800, xp: 150, level: 2 },
      ];
      const opponentCurve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 600, xp: 120, level: 1 },
      ];
      const minuteMs = 60_000;

      const result = computeGoldDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBe(200); // 800 - 600
    });

    it('should use the closest frame without exceeding the minute', () => {
      const selfCurve: GoldCurvePoint[] = [
        { timestamp: 30_000, totalGold: 300, xp: 50, level: 1 },
        { timestamp: 60_000, totalGold: 800, xp: 150, level: 2 },
        { timestamp: 120_000, totalGold: 1500, xp: 300, level: 3 },
      ];
      const opponentCurve: GoldCurvePoint[] = [
        { timestamp: 30_000, totalGold: 250, xp: 40, level: 1 },
        { timestamp: 90_000, totalGold: 1000, xp: 200, level: 2 },
      ];
      const minuteMs = 75_000; // Between 60k and 120k for self, between 30k (closest) and 90k for opponent

      const result = computeGoldDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBe(550); // 800 - 250 (closest frames <= 75_000 in each curve)
    });

    it('should handle negative gold diff', () => {
      const selfCurve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 500, xp: 100, level: 1 },
      ];
      const opponentCurve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 800, xp: 150, level: 2 },
      ];
      const minuteMs = 60_000;

      const result = computeGoldDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBe(-300); // 500 - 800
    });

    it('should handle zero gold diff', () => {
      const selfCurve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 750, xp: 125, level: 2 },
      ];
      const opponentCurve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 750, xp: 125, level: 2 },
      ];
      const minuteMs = 60_000;

      const result = computeGoldDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBe(0);
    });

    it('should use frame closest without exceeding when both curves have multiple frames', () => {
      const selfCurve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 500, xp: 100, level: 1 },
        { timestamp: 120_000, totalGold: 1000, xp: 200, level: 2 },
        { timestamp: 180_000, totalGold: 1500, xp: 300, level: 3 },
      ];
      const opponentCurve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 450, xp: 90, level: 1 },
        { timestamp: 120_000, totalGold: 950, xp: 190, level: 2 },
        { timestamp: 180_000, totalGold: 1450, xp: 290, level: 3 },
      ];
      const minuteMs = 150_000; // Between 120k and 180k

      const result = computeGoldDiffAtMinute(selfCurve, opponentCurve, minuteMs);

      expect(result).toBe(50); // 1000 - 950
    });
  });

  describe('detectPowerSpikes', () => {
    it('should detect power spike when gold increases by exactly threshold amount', () => {
      const curve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 500, xp: 100, level: 1 },
        { timestamp: 120_000, totalGold: 2000, xp: 200, level: 2 }, // 1500 increase = threshold
      ];

      const result = detectPowerSpikes(curve);

      expect(result).toEqual([120_000]);
    });

    it('should not detect power spike when gold increase is below threshold', () => {
      const curve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 500, xp: 100, level: 1 },
        { timestamp: 120_000, totalGold: 1999, xp: 200, level: 2 }, // 1499 increase < threshold
      ];

      const result = detectPowerSpikes(curve);

      expect(result).toEqual([]);
    });

    it('should detect power spike when gold increase is above threshold', () => {
      const curve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 500, xp: 100, level: 1 },
        { timestamp: 120_000, totalGold: 2001, xp: 200, level: 2 }, // 1501 increase > threshold
      ];

      const result = detectPowerSpikes(curve);

      expect(result).toEqual([120_000]);
    });

    it('should not duplicate spike when gold remains high in next frame', () => {
      const curve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 500, xp: 100, level: 1 },
        { timestamp: 120_000, totalGold: 2000, xp: 200, level: 2 }, // 1500 spike
        { timestamp: 180_000, totalGold: 2100, xp: 250, level: 2 }, // Only 100 increase, no new spike
      ];

      const result = detectPowerSpikes(curve);

      expect(result).toEqual([120_000]); // Only one spike at 120k
    });

    it('should detect multiple spikes when there are multiple threshold breaches', () => {
      const curve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 500, xp: 100, level: 1 },
        { timestamp: 120_000, totalGold: 2000, xp: 200, level: 2 }, // 1500 spike
        { timestamp: 180_000, totalGold: 2200, xp: 250, level: 2 }, // 200 increase, no spike
        { timestamp: 240_000, totalGold: 3700, xp: 350, level: 3 }, // 1500 spike
      ];

      const result = detectPowerSpikes(curve);

      expect(result).toEqual([120_000, 240_000]);
    });

    it('should handle empty curve', () => {
      const curve: GoldCurvePoint[] = [];

      const result = detectPowerSpikes(curve);

      expect(result).toEqual([]);
    });

    it('should handle single point curve', () => {
      const curve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 500, xp: 100, level: 1 },
      ];

      const result = detectPowerSpikes(curve);

      expect(result).toEqual([]);
    });

    it('should handle curve with no spikes', () => {
      const curve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 500, xp: 100, level: 1 },
        { timestamp: 120_000, totalGold: 700, xp: 150, level: 2 }, // 200 increase
        { timestamp: 180_000, totalGold: 900, xp: 200, level: 2 }, // 200 increase
        { timestamp: 240_000, totalGold: 1100, xp: 250, level: 3 }, // 200 increase
      ];

      const result = detectPowerSpikes(curve);

      expect(result).toEqual([]);
    });

    it('should detect spike followed immediately by another spike', () => {
      const curve: GoldCurvePoint[] = [
        { timestamp: 60_000, totalGold: 500, xp: 100, level: 1 },
        { timestamp: 120_000, totalGold: 2000, xp: 200, level: 2 }, // 1500 spike
        { timestamp: 180_000, totalGold: 3500, xp: 300, level: 3 }, // 1500 spike
      ];

      const result = detectPowerSpikes(curve);

      expect(result).toEqual([120_000, 180_000]);
    });

    it('should verify POWER_SPIKE_GOLD_DELTA_THRESHOLD constant value', () => {
      expect(POWER_SPIKE_GOLD_DELTA_THRESHOLD).toBe(1500);
    });
  });
});
