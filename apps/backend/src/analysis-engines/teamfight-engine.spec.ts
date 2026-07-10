import { detectTeamfights, participationRate, TEAMFIGHT_DISTANCE_THRESHOLD, TEAMFIGHT_TIME_WINDOW_MS, MIN_KILLS_FOR_TEAMFIGHT, Teamfight } from './teamfight-engine';
import { TimelineEvent } from './raw-match.types';

type ChampionKillEvent = Extract<TimelineEvent, { type: 'CHAMPION_KILL' }>;

describe('TeamfightEngine', () => {
  describe('detectTeamfights', () => {
    it('should detect a single teamfight with 3 kills close in time and space', () => {
      const killEvents: ChampionKillEvent[] = [
        {
          type: 'CHAMPION_KILL',
          timestamp: 1000,
          killerId: 1,
          victimId: 6,
          assistingParticipantIds: [],
          position: { x: 5000, y: 5000 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 5000, // 4 seconds later, within 15s window
          killerId: 2,
          victimId: 7,
          assistingParticipantIds: [],
          position: { x: 5100, y: 5100 }, // ~141 units away, well within 4000 threshold
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 10000, // 5 more seconds, within 15s window from previous
          killerId: 3,
          victimId: 8,
          assistingParticipantIds: [],
          position: { x: 5200, y: 5200 }, // ~141 units from previous
        },
      ];

      const participantIdToTeamId = new Map([
        [1, 100],
        [2, 100],
        [3, 100],
        [6, 200],
        [7, 200],
        [8, 200],
      ]);

      const result = detectTeamfights(killEvents, participantIdToTeamId);

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        startTimestamp: 1000,
        endTimestamp: 10000,
        kills: 3,
      });
      expect(result[0].participantIds).toEqual(new Set([1, 2, 3, 6, 7, 8]));
      expect(result[0].killsByTeam).toEqual({ 100: 3 });
    });

    it('should discard a cluster with only 2 kills', () => {
      const killEvents: ChampionKillEvent[] = [
        {
          type: 'CHAMPION_KILL',
          timestamp: 1000,
          killerId: 1,
          victimId: 6,
          assistingParticipantIds: [],
          position: { x: 5000, y: 5000 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 5000,
          killerId: 2,
          victimId: 7,
          assistingParticipantIds: [],
          position: { x: 5100, y: 5100 },
        },
      ];

      const participantIdToTeamId = new Map([
        [1, 100],
        [2, 100],
        [6, 200],
        [7, 200],
      ]);

      const result = detectTeamfights(killEvents, participantIdToTeamId);

      expect(result).toEqual([]);
    });

    it('should create separate clusters for kills far apart in time', () => {
      const killEvents: ChampionKillEvent[] = [
        {
          type: 'CHAMPION_KILL',
          timestamp: 1000,
          killerId: 1,
          victimId: 6,
          assistingParticipantIds: [],
          position: { x: 5000, y: 5000 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 20000, // 19 seconds later, outside 15s window
          killerId: 2,
          victimId: 7,
          assistingParticipantIds: [],
          position: { x: 5100, y: 5100 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 25000, // within 15s of previous
          killerId: 3,
          victimId: 8,
          assistingParticipantIds: [],
          position: { x: 5200, y: 5200 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 30000,
          killerId: 4,
          victimId: 9,
          assistingParticipantIds: [],
          position: { x: 5300, y: 5300 },
        },
      ];

      const participantIdToTeamId = new Map([
        [1, 100],
        [2, 100],
        [3, 100],
        [4, 100],
        [6, 200],
        [7, 200],
        [8, 200],
        [9, 200],
      ]);

      const result = detectTeamfights(killEvents, participantIdToTeamId);

      // First cluster: only kill at 1000 → discarded (< 3 kills)
      // Second cluster: kills at 20000, 25000, 30000 (3 kills) → accepted
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        startTimestamp: 20000,
        endTimestamp: 30000,
        kills: 3,
      });
    });

    it('should separate clusters when kills are close in time but far in space', () => {
      const killEvents: ChampionKillEvent[] = [
        {
          type: 'CHAMPION_KILL',
          timestamp: 1000,
          killerId: 1,
          victimId: 6,
          assistingParticipantIds: [],
          position: { x: 500, y: 500 }, // top lane area
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 5000, // only 4 seconds later, within time window
          killerId: 2,
          victimId: 7,
          assistingParticipantIds: [],
          position: { x: 14000, y: 14000 }, // bottom lane, ~19052 units away
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 9000, // within time window from previous
          killerId: 3,
          victimId: 8,
          assistingParticipantIds: [],
          position: { x: 14100, y: 14100 }, // close to previous
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 13000, // within time window from previous
          killerId: 4,
          victimId: 9,
          assistingParticipantIds: [],
          position: { x: 14200, y: 14200 },
        },
      ];

      const participantIdToTeamId = new Map([
        [1, 100],
        [2, 100],
        [3, 100],
        [4, 100],
        [6, 200],
        [7, 200],
        [8, 200],
        [9, 200],
      ]);

      const result = detectTeamfights(killEvents, participantIdToTeamId);

      // First kill at top lane (500, 500) → cluster size 1 → discarded
      // Three kills at bottom lane (14000+, 14000+) → cluster size 3 → accepted
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        startTimestamp: 5000,
        endTimestamp: 13000,
        kills: 3,
      });
    });

    it('should correctly count kills by team even with unequal participation', () => {
      const killEvents: ChampionKillEvent[] = [
        {
          type: 'CHAMPION_KILL',
          timestamp: 1000,
          killerId: 1, // team 100
          victimId: 6,
          assistingParticipantIds: [],
          position: { x: 5000, y: 5000 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 5000,
          killerId: 2, // team 100
          victimId: 7,
          assistingParticipantIds: [],
          position: { x: 5100, y: 5100 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 10000,
          killerId: 3, // team 100
          victimId: 8,
          assistingParticipantIds: [],
          position: { x: 5200, y: 5200 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 12000,
          killerId: 6, // team 200 (victim becomes killer)
          victimId: 4,
          assistingParticipantIds: [],
          position: { x: 5250, y: 5250 },
        },
      ];

      const participantIdToTeamId = new Map([
        [1, 100],
        [2, 100],
        [3, 100],
        [4, 100],
        [6, 200],
        [7, 200],
        [8, 200],
      ]);

      const result = detectTeamfights(killEvents, participantIdToTeamId);

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        kills: 4,
        killsByTeam: { 100: 3, 200: 1 },
      });
    });

    it('should include all participants (killers, victims, assists) in participantIds', () => {
      const killEvents: ChampionKillEvent[] = [
        {
          type: 'CHAMPION_KILL',
          timestamp: 1000,
          killerId: 1,
          victimId: 6,
          assistingParticipantIds: [2, 3], // assists from 2 and 3
          position: { x: 5000, y: 5000 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 5000,
          killerId: 4,
          victimId: 7,
          assistingParticipantIds: [2], // assist from 2
          position: { x: 5100, y: 5100 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 10000,
          killerId: 5,
          victimId: 8,
          assistingParticipantIds: [], // no assists
          position: { x: 5200, y: 5200 },
        },
      ];

      const participantIdToTeamId = new Map([
        [1, 100],
        [2, 100],
        [3, 100],
        [4, 100],
        [5, 100],
        [6, 200],
        [7, 200],
        [8, 200],
      ]);

      const result = detectTeamfights(killEvents, participantIdToTeamId);

      expect(result).toHaveLength(1);
      // killers: 1, 4, 5; victims: 6, 7, 8; assists: 2 (appears twice), 3
      // unique: 1, 2, 3, 4, 5, 6, 7, 8
      expect(result[0].participantIds).toEqual(new Set([1, 2, 3, 4, 5, 6, 7, 8]));
    });

    it('should handle events not in chronological order by sorting internally', () => {
      const killEvents: ChampionKillEvent[] = [
        {
          type: 'CHAMPION_KILL',
          timestamp: 10000, // out of order
          killerId: 3,
          victimId: 8,
          assistingParticipantIds: [],
          position: { x: 5200, y: 5200 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 1000, // first
          killerId: 1,
          victimId: 6,
          assistingParticipantIds: [],
          position: { x: 5000, y: 5000 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 5000, // second
          killerId: 2,
          victimId: 7,
          assistingParticipantIds: [],
          position: { x: 5100, y: 5100 },
        },
      ];

      const participantIdToTeamId = new Map([
        [1, 100],
        [2, 100],
        [3, 100],
        [6, 200],
        [7, 200],
        [8, 200],
      ]);

      const result = detectTeamfights(killEvents, participantIdToTeamId);

      // Should be sorted to 1000, 5000, 10000 and detected as single teamfight
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        startTimestamp: 1000,
        endTimestamp: 10000,
        kills: 3,
      });
    });

    it('should ignore participantIds not in the map when counting killsByTeam', () => {
      const killEvents: ChampionKillEvent[] = [
        {
          type: 'CHAMPION_KILL',
          timestamp: 1000,
          killerId: 1, // in map
          victimId: 6,
          assistingParticipantIds: [],
          position: { x: 5000, y: 5000 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 5000,
          killerId: 999, // NOT in map (e.g., minion/tower, hypothetically)
          victimId: 7,
          assistingParticipantIds: [],
          position: { x: 5100, y: 5100 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 10000,
          killerId: 2, // in map
          victimId: 8,
          assistingParticipantIds: [],
          position: { x: 5200, y: 5200 },
        },
      ];

      const participantIdToTeamId = new Map([
        [1, 100],
        [2, 100],
        [6, 200],
        [7, 200],
        [8, 200],
      ]);
      // 999 is NOT in the map

      const result = detectTeamfights(killEvents, participantIdToTeamId);

      expect(result).toHaveLength(1);
      // kills: 3, but only 1 and 2 (team 100) are counted
      expect(result[0].killsByTeam).toEqual({ 100: 2 });
    });

    it('should handle empty input', () => {
      const killEvents: ChampionKillEvent[] = [];
      const participantIdToTeamId = new Map<number, number>();

      const result = detectTeamfights(killEvents, participantIdToTeamId);

      expect(result).toEqual([]);
    });

    it('should detect multiple separate teamfights', () => {
      const killEvents: ChampionKillEvent[] = [
        // First teamfight around timestamp 1000
        {
          type: 'CHAMPION_KILL',
          timestamp: 1000,
          killerId: 1,
          victimId: 6,
          assistingParticipantIds: [],
          position: { x: 5000, y: 5000 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 3000,
          killerId: 2,
          victimId: 7,
          assistingParticipantIds: [],
          position: { x: 5100, y: 5100 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 5000,
          killerId: 3,
          victimId: 8,
          assistingParticipantIds: [],
          position: { x: 5200, y: 5200 },
        },
        // Gap > 15 seconds
        // Second teamfight around timestamp 25000
        {
          type: 'CHAMPION_KILL',
          timestamp: 25000,
          killerId: 4,
          victimId: 9,
          assistingParticipantIds: [],
          position: { x: 6000, y: 6000 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 27000,
          killerId: 1,
          victimId: 10,
          assistingParticipantIds: [],
          position: { x: 6100, y: 6100 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 29000,
          killerId: 2,
          victimId: 11,
          assistingParticipantIds: [],
          position: { x: 6200, y: 6200 },
        },
      ];

      const participantIdToTeamId = new Map([
        [1, 100],
        [2, 100],
        [3, 100],
        [4, 100],
        [6, 200],
        [7, 200],
        [8, 200],
        [9, 200],
        [10, 200],
        [11, 200],
      ]);

      const result = detectTeamfights(killEvents, participantIdToTeamId);

      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        startTimestamp: 1000,
        endTimestamp: 5000,
        kills: 3,
      });
      expect(result[1]).toMatchObject({
        startTimestamp: 25000,
        endTimestamp: 29000,
        kills: 3,
      });
    });
  });

  describe('participationRate', () => {
    it('should return true if participant is in the fight', () => {
      const fight: Teamfight = {
        startTimestamp: 1000,
        endTimestamp: 10000,
        kills: 3,
        participantIds: new Set([1, 2, 3, 6, 7, 8]),
        killsByTeam: { 100: 3, 200: 0 },
      };

      expect(participationRate(fight, 1)).toBe(true);
      expect(participationRate(fight, 6)).toBe(true);
      expect(participationRate(fight, 8)).toBe(true);
    });

    it('should return false if participant is not in the fight', () => {
      const fight: Teamfight = {
        startTimestamp: 1000,
        endTimestamp: 10000,
        kills: 3,
        participantIds: new Set([1, 2, 3, 6, 7, 8]),
        killsByTeam: { 100: 3, 200: 0 },
      };

      expect(participationRate(fight, 4)).toBe(false);
      expect(participationRate(fight, 5)).toBe(false);
      expect(participationRate(fight, 10)).toBe(false);
    });

    it('should return false for participant not in an empty teamfight', () => {
      const fight: Teamfight = {
        startTimestamp: 0,
        endTimestamp: 0,
        kills: 0,
        participantIds: new Set(),
        killsByTeam: {},
      };

      expect(participationRate(fight, 1)).toBe(false);
    });
  });

  describe('constants', () => {
    it('should export TEAMFIGHT_TIME_WINDOW_MS as 15000', () => {
      expect(TEAMFIGHT_TIME_WINDOW_MS).toBe(15_000);
    });

    it('should export TEAMFIGHT_DISTANCE_THRESHOLD as 4000', () => {
      expect(TEAMFIGHT_DISTANCE_THRESHOLD).toBe(4000);
    });

    it('should export MIN_KILLS_FOR_TEAMFIGHT as 3', () => {
      expect(MIN_KILLS_FOR_TEAMFIGHT).toBe(3);
    });
  });
});
