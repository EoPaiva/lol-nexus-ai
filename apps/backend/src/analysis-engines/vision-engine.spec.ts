import { computeWardEfficiency, computeVisionScorePerMin, countWardEvents } from './vision-engine';
import { TimelineEvent } from './raw-match.types';

describe('VisionEngine', () => {
  describe('computeWardEfficiency', () => {
    it('should return 0 when wardsPlaced is 0 (no division by zero)', () => {
      const result = computeWardEfficiency(0, 5);
      expect(result).toBe(0);
    });

    it('should compute correct efficiency ratio', () => {
      const result = computeWardEfficiency(10, 5);
      expect(result).toBe(0.5);
    });

    it('should handle perfect efficiency (all wards killed)', () => {
      const result = computeWardEfficiency(8, 8);
      expect(result).toBe(1);
    });

    it('should handle over-efficiency (killed > placed, theoretically possible)', () => {
      const result = computeWardEfficiency(5, 10);
      expect(result).toBe(2);
    });
  });

  describe('computeVisionScorePerMin', () => {
    it('should compute vision score per minute correctly', () => {
      const visionScore = 60;
      const gameDurationSeconds = 1800; // 30 minutes
      const result = computeVisionScorePerMin(visionScore, gameDurationSeconds);
      expect(result).toBe(2); // 60 / 30
    });

    it('should handle short games', () => {
      const visionScore = 20;
      const gameDurationSeconds = 600; // 10 minutes
      const result = computeVisionScorePerMin(visionScore, gameDurationSeconds);
      expect(result).toBe(2); // 20 / 10
    });

    it('should handle long games', () => {
      const visionScore = 120;
      const gameDurationSeconds = 3600; // 60 minutes
      const result = computeVisionScorePerMin(visionScore, gameDurationSeconds);
      expect(result).toBe(2); // 120 / 60
    });

    it('should handle zero vision score', () => {
      const result = computeVisionScorePerMin(0, 1800);
      expect(result).toBe(0);
    });
  });

  describe('countWardEvents', () => {
    it('should count WARD_PLACED events with matching creatorId', () => {
      const events: TimelineEvent[] = [
        {
          type: 'WARD_PLACED',
          timestamp: 100,
          creatorId: 1,
          wardType: 'YELLOW_TRINKET',
        },
        {
          type: 'WARD_PLACED',
          timestamp: 200,
          creatorId: 1,
          wardType: 'CONTROL_WARD',
        },
      ];

      const result = countWardEvents(events, 1);
      expect(result.placed).toBe(2);
    });

    it('should count CONTROL_WARD separately in controlWardsPlaced', () => {
      const events: TimelineEvent[] = [
        {
          type: 'WARD_PLACED',
          timestamp: 100,
          creatorId: 1,
          wardType: 'CONTROL_WARD',
        },
        {
          type: 'WARD_PLACED',
          timestamp: 200,
          creatorId: 1,
          wardType: 'CONTROL_WARD',
        },
        {
          type: 'WARD_PLACED',
          timestamp: 300,
          creatorId: 1,
          wardType: 'YELLOW_TRINKET',
        },
      ];

      const result = countWardEvents(events, 1);
      expect(result.placed).toBe(3);
      expect(result.controlWardsPlaced).toBe(2);
    });

    it('should not count WARD_PLACED from different creatorId', () => {
      const events: TimelineEvent[] = [
        {
          type: 'WARD_PLACED',
          timestamp: 100,
          creatorId: 1,
          wardType: 'YELLOW_TRINKET',
        },
        {
          type: 'WARD_PLACED',
          timestamp: 200,
          creatorId: 2,
          wardType: 'YELLOW_TRINKET',
        },
      ];

      const result = countWardEvents(events, 1);
      expect(result.placed).toBe(1);
      expect(result.controlWardsPlaced).toBe(0);
    });

    it('should count WARD_KILL events with matching killerId', () => {
      const events: TimelineEvent[] = [
        {
          type: 'WARD_KILL',
          timestamp: 100,
          killerId: 1,
          wardType: 'YELLOW_TRINKET',
        },
        {
          type: 'WARD_KILL',
          timestamp: 200,
          killerId: 1,
          wardType: 'CONTROL_WARD',
        },
      ];

      const result = countWardEvents(events, 1);
      expect(result.killed).toBe(2);
    });

    it('should not count WARD_KILL from different killerId', () => {
      const events: TimelineEvent[] = [
        {
          type: 'WARD_KILL',
          timestamp: 100,
          killerId: 1,
          wardType: 'YELLOW_TRINKET',
        },
        {
          type: 'WARD_KILL',
          timestamp: 200,
          killerId: 2,
          wardType: 'CONTROL_WARD',
        },
      ];

      const result = countWardEvents(events, 1);
      expect(result.killed).toBe(1);
    });

    it('should handle mix of WARD_PLACED and WARD_KILL events', () => {
      const events: TimelineEvent[] = [
        {
          type: 'WARD_PLACED',
          timestamp: 100,
          creatorId: 1,
          wardType: 'YELLOW_TRINKET',
        },
        {
          type: 'WARD_PLACED',
          timestamp: 200,
          creatorId: 1,
          wardType: 'CONTROL_WARD',
        },
        {
          type: 'WARD_KILL',
          timestamp: 300,
          killerId: 1,
          wardType: 'YELLOW_TRINKET',
        },
        {
          type: 'WARD_KILL',
          timestamp: 400,
          killerId: 1,
          wardType: 'CONTROL_WARD',
        },
      ];

      const result = countWardEvents(events, 1);
      expect(result.placed).toBe(2);
      expect(result.controlWardsPlaced).toBe(1);
      expect(result.killed).toBe(2);
    });

    it('should ignore non-ward events', () => {
      const events: TimelineEvent[] = [
        {
          type: 'CHAMPION_KILL',
          timestamp: 100,
          killerId: 1,
          victimId: 2,
          assistingParticipantIds: [],
          position: { x: 0, y: 0 },
        },
        {
          type: 'WARD_PLACED',
          timestamp: 200,
          creatorId: 1,
          wardType: 'YELLOW_TRINKET',
        },
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 300,
          killerId: 1,
          monsterType: 'DRAGON',
          position: { x: 0, y: 0 },
        },
      ];

      const result = countWardEvents(events, 1);
      expect(result.placed).toBe(1);
      expect(result.controlWardsPlaced).toBe(0);
      expect(result.killed).toBe(0);
    });

    it('should return zero counts for empty events array', () => {
      const result = countWardEvents([], 1);
      expect(result.placed).toBe(0);
      expect(result.controlWardsPlaced).toBe(0);
      expect(result.killed).toBe(0);
    });

    it('should return zero counts when participantId does not match any events', () => {
      const events: TimelineEvent[] = [
        {
          type: 'WARD_PLACED',
          timestamp: 100,
          creatorId: 2,
          wardType: 'YELLOW_TRINKET',
        },
        {
          type: 'WARD_KILL',
          timestamp: 200,
          killerId: 3,
          wardType: 'CONTROL_WARD',
        },
      ];

      const result = countWardEvents(events, 1);
      expect(result.placed).toBe(0);
      expect(result.controlWardsPlaced).toBe(0);
      expect(result.killed).toBe(0);
    });
  });
});
