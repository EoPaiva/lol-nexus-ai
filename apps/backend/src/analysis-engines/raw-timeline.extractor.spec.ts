import { extractFrames, participantIdForPuuid } from './raw-timeline.extractor';
import { RiotMatchTimelineDto } from '../riot/riot-gateway.dto';

describe('raw-timeline.extractor', () => {
  describe('extractFrames', () => {
    it('should extract frames with all known event types', () => {
      const rawTimeline: RiotMatchTimelineDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001', 'puuid-002', 'puuid-003', 'puuid-004', 'puuid-005', 'puuid-006', 'puuid-007', 'puuid-008', 'puuid-009', 'puuid-010'],
        },
        info: {
          frameInterval: 60000,
          frames: [
            {
              timestamp: 60000,
              participantFrames: {
                '1': {
                  participantId: 1,
                  totalGold: 1000,
                  currentGold: 500,
                  level: 2,
                  xp: 800,
                  minionsKilled: 5,
                  jungleMinionsKilled: 0,
                  position: { x: 100, y: 100 },
                },
              },
              events: [
                {
                  type: 'CHAMPION_KILL',
                  timestamp: 50000,
                  killerId: 1,
                  victimId: 6,
                  assistingParticipantIds: [2],
                  position: { x: 150, y: 150 },
                },
                {
                  type: 'ELITE_MONSTER_KILL',
                  timestamp: 55000,
                  killerId: 1,
                  monsterType: 'DRAGON',
                  monsterSubType: 'FIRE_DRAGON',
                  position: { x: 200, y: 200 },
                },
                {
                  type: 'BUILDING_KILL',
                  timestamp: 58000,
                  killerId: 1,
                  buildingType: 'TOWER_BUILDING',
                  laneType: 'MIDDLE_LANE',
                  towerType: 'OUTER_TURRET',
                  position: { x: 250, y: 250 },
                },
                {
                  type: 'WARD_PLACED',
                  timestamp: 59000,
                  creatorId: 1,
                  wardType: 'CONTROL_WARD',
                },
                {
                  type: 'WARD_KILL',
                  timestamp: 59500,
                  killerId: 2,
                  wardType: 'VISION_WARD',
                },
              ] as Array<Record<string, unknown>>,
            },
          ] as Array<Record<string, unknown>>,
        },
      };

      const result = extractFrames(rawTimeline);

      expect(result).toHaveLength(1);
      expect(result[0].timestamp).toBe(60000);
      expect(result[0].events).toHaveLength(5);

      // Check CHAMPION_KILL
      expect(result[0].events[0]).toEqual({
        type: 'CHAMPION_KILL',
        timestamp: 50000,
        killerId: 1,
        victimId: 6,
        assistingParticipantIds: [2],
        position: { x: 150, y: 150 },
      });

      // Check ELITE_MONSTER_KILL
      expect(result[0].events[1]).toEqual({
        type: 'ELITE_MONSTER_KILL',
        timestamp: 55000,
        killerId: 1,
        monsterType: 'DRAGON',
        monsterSubType: 'FIRE_DRAGON',
        position: { x: 200, y: 200 },
      });

      // Check BUILDING_KILL
      expect(result[0].events[2]).toEqual({
        type: 'BUILDING_KILL',
        timestamp: 58000,
        killerId: 1,
        buildingType: 'TOWER_BUILDING',
        laneType: 'MIDDLE_LANE',
        towerType: 'OUTER_TURRET',
        position: { x: 250, y: 250 },
      });

      // Check WARD_PLACED
      expect(result[0].events[3]).toEqual({
        type: 'WARD_PLACED',
        timestamp: 59000,
        creatorId: 1,
        wardType: 'CONTROL_WARD',
      });

      // Check WARD_KILL
      expect(result[0].events[4]).toEqual({
        type: 'WARD_KILL',
        timestamp: 59500,
        killerId: 2,
        wardType: 'VISION_WARD',
      });
    });

    it('should filter out unknown event types', () => {
      const rawTimeline: RiotMatchTimelineDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001', 'puuid-002', 'puuid-003', 'puuid-004', 'puuid-005', 'puuid-006', 'puuid-007', 'puuid-008', 'puuid-009', 'puuid-010'],
        },
        info: {
          frameInterval: 60000,
          frames: [
            {
              timestamp: 60000,
              participantFrames: {},
              events: [
                {
                  type: 'CHAMPION_KILL',
                  timestamp: 50000,
                  killerId: 1,
                  victimId: 6,
                  assistingParticipantIds: [],
                  position: { x: 150, y: 150 },
                },
                {
                  type: 'ITEM_PURCHASED',
                  timestamp: 52000,
                  participantId: 1,
                  itemId: 3025,
                },
                {
                  type: 'LEVEL_UP',
                  timestamp: 54000,
                  participantId: 1,
                  level: 3,
                },
                {
                  type: 'SKILL_LEVEL_UP',
                  timestamp: 56000,
                  participantId: 1,
                  skillSlot: 0,
                  levelUpType: 'NORMAL',
                },
              ] as Array<Record<string, unknown>>,
            },
          ] as Array<Record<string, unknown>>,
        },
      };

      const result = extractFrames(rawTimeline);

      expect(result).toHaveLength(1);
      expect(result[0].events).toHaveLength(1);
      expect(result[0].events[0].type).toBe('CHAMPION_KILL');
    });

    it('should handle frames with mixed known and unknown events', () => {
      const rawTimeline: RiotMatchTimelineDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001', 'puuid-002', 'puuid-003', 'puuid-004', 'puuid-005', 'puuid-006', 'puuid-007', 'puuid-008', 'puuid-009', 'puuid-010'],
        },
        info: {
          frameInterval: 60000,
          frames: [
            {
              timestamp: 60000,
              participantFrames: {},
              events: [
                { type: 'WARD_PLACED', timestamp: 30000, creatorId: 1, wardType: 'CONTROL_WARD' },
                { type: 'GAME_END', timestamp: 40000 },
                { type: 'ELITE_MONSTER_KILL', timestamp: 50000, killerId: 1, monsterType: 'BARON_NASHOR', position: { x: 100, y: 100 } },
              ] as Array<Record<string, unknown>>,
            },
          ] as Array<Record<string, unknown>>,
        },
      };

      const result = extractFrames(rawTimeline);

      expect(result[0].events).toHaveLength(2);
      expect(result[0].events[0].type).toBe('WARD_PLACED');
      expect(result[0].events[1].type).toBe('ELITE_MONSTER_KILL');
    });

    it('should handle frames without events', () => {
      const rawTimeline: RiotMatchTimelineDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001'],
        },
        info: {
          frameInterval: 60000,
          frames: [
            {
              timestamp: 60000,
              participantFrames: {},
              events: [] as Array<Record<string, unknown>>,
            },
          ] as Array<Record<string, unknown>>,
        },
      };

      const result = extractFrames(rawTimeline);

      expect(result).toHaveLength(1);
      expect(result[0].events).toHaveLength(0);
    });

    it('should map participantFrames (objeto indexado por participantId, formato real da Riot Timeline API) sem filtrar', () => {
      const rawTimeline: RiotMatchTimelineDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001', 'puuid-002'],
        },
        info: {
          frameInterval: 60000,
          frames: [
            {
              timestamp: 60000,
              participantFrames: {
                '1': {
                  participantId: 1,
                  totalGold: 1000,
                  currentGold: 500,
                  level: 2,
                  xp: 800,
                  minionsKilled: 5,
                  jungleMinionsKilled: 1,
                  position: { x: 100, y: 100 },
                },
                '2': {
                  participantId: 2,
                  totalGold: 900,
                  currentGold: 400,
                  level: 2,
                  xp: 700,
                  minionsKilled: 3,
                  jungleMinionsKilled: 0,
                  position: null,
                },
              },
              events: [] as Array<Record<string, unknown>>,
            },
          ] as Array<Record<string, unknown>>,
        },
      };

      const result = extractFrames(rawTimeline);

      expect(result[0].participantFrames).toHaveLength(2);
      expect(result[0].participantFrames[0]).toEqual({
        participantId: 1,
        totalGold: 1000,
        currentGold: 500,
        level: 2,
        xp: 800,
        minionsKilled: 5,
        jungleMinionsKilled: 1,
        position: { x: 100, y: 100 },
      });
      expect(result[0].participantFrames[1].position).toBeNull();
    });

    it('deve usar fallback 0 em campos numéricos ausentes de eventos e participantFrames', () => {
      const rawTimeline: RiotMatchTimelineDto = {
        metadata: { matchId: 'match123', participants: ['puuid-001'] },
        info: {
          frameInterval: 60000,
          frames: [
            {
              timestamp: 60000,
              participantFrames: {
                '1': { participantId: 1 }, // sem totalGold/currentGold/level/xp/minionsKilled/jungleMinionsKilled/position
              },
              events: [
                { type: 'CHAMPION_KILL', killerId: 1, victimId: 2 }, // sem timestamp/assistingParticipantIds/position
              ] as Array<Record<string, unknown>>,
            },
          ] as Array<Record<string, unknown>>,
        },
      };

      const result = extractFrames(rawTimeline);

      expect(result[0].participantFrames[0]).toEqual({
        participantId: 1,
        totalGold: 0,
        currentGold: 0,
        level: 0,
        xp: 0,
        minionsKilled: 0,
        jungleMinionsKilled: 0,
        position: null,
      });
      expect(result[0].events[0]).toEqual({
        type: 'CHAMPION_KILL',
        timestamp: 0,
        killerId: 1,
        victimId: 2,
        assistingParticipantIds: [],
        position: { x: 0, y: 0 },
      });
    });
  });

  describe('participantIdForPuuid', () => {
    it('should return correct participantId for puuid at index 0', () => {
      const rawTimeline: RiotMatchTimelineDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001', 'puuid-002', 'puuid-003'],
        },
        info: {
          frameInterval: 60000,
          frames: [] as Array<Record<string, unknown>>,
        },
      };

      const result = participantIdForPuuid(rawTimeline, 'puuid-001');

      expect(result).toBe(1);
    });

    it('should return correct participantId for puuid at index 9', () => {
      const rawTimeline: RiotMatchTimelineDto = {
        metadata: {
          matchId: 'match123',
          participants: [
            'puuid-001',
            'puuid-002',
            'puuid-003',
            'puuid-004',
            'puuid-005',
            'puuid-006',
            'puuid-007',
            'puuid-008',
            'puuid-009',
            'puuid-010',
          ],
        },
        info: {
          frameInterval: 60000,
          frames: [] as Array<Record<string, unknown>>,
        },
      };

      const result = participantIdForPuuid(rawTimeline, 'puuid-010');

      expect(result).toBe(10);
    });

    it('should throw error if puuid not found', () => {
      const rawTimeline: RiotMatchTimelineDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001', 'puuid-002'],
        },
        info: {
          frameInterval: 60000,
          frames: [] as Array<Record<string, unknown>>,
        },
      };

      expect(() => participantIdForPuuid(rawTimeline, 'puuid-nonexistent')).toThrow(
        'Participant with puuid puuid-nonexistent not found in timeline',
      );
    });

    it('should handle all 10 participants correctly', () => {
      const rawTimeline: RiotMatchTimelineDto = {
        metadata: {
          matchId: 'match123',
          participants: [
            'puuid-001',
            'puuid-002',
            'puuid-003',
            'puuid-004',
            'puuid-005',
            'puuid-006',
            'puuid-007',
            'puuid-008',
            'puuid-009',
            'puuid-010',
          ],
        },
        info: {
          frameInterval: 60000,
          frames: [] as Array<Record<string, unknown>>,
        },
      };

      for (let i = 0; i < 10; i++) {
        const result = participantIdForPuuid(rawTimeline, `puuid-${String(i + 1).padStart(3, '0')}`);
        expect(result).toBe(i + 1);
      }
    });
  });
});
