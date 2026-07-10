import {
  findLaneOpponent,
  splitGamePhases,
  computeLanePressure,
  EARLY_GAME_CUTOFF_MS,
  MID_GAME_CUTOFF_MS,
} from './lane-analyzer';
import { RawParticipantStats, TimelineFrame } from './raw-match.types';
import { GoldCurvePoint } from './gold-engine';

describe('LaneAnalyzer', () => {
  describe('findLaneOpponent', () => {
    const makeParticipant = (
      overrides?: Partial<RawParticipantStats>,
    ): RawParticipantStats => ({
      puuid: 'test-puuid',
      teamId: 100,
      teamPosition: 'MIDDLE',
      win: true,
      physicalDamageDealtToChampions: 0,
      magicDamageDealtToChampions: 0,
      trueDamageDealtToChampions: 0,
      totalDamageDealtToChampions: 0,
      totalDamageTaken: 0,
      damageSelfMitigated: 0,
      damageDealtToBuildings: 0,
      damageDealtToObjectives: 0,
      damageDealtToTurrets: 0,
      totalMinionsKilled: 0,
      neutralMinionsKilled: 0,
      wardsPlaced: 0,
      wardsKilled: 0,
      visionWardsBoughtInGame: 0,
      visionScore: 0,
      turretKills: 0,
      inhibitorKills: 0,
      ...overrides,
    });

    it('should find lane opponent with same teamPosition and different teamId', () => {
      const self = makeParticipant({ puuid: 'self', teamId: 100, teamPosition: 'MIDDLE' });
      const opponent = makeParticipant({
        puuid: 'opponent',
        teamId: 200,
        teamPosition: 'MIDDLE',
      });
      const other = makeParticipant({
        puuid: 'other',
        teamId: 100,
        teamPosition: 'TOP',
      });

      const result = findLaneOpponent([self, opponent, other], self);

      expect(result).toEqual(opponent);
    });

    it('should return null when teamPosition is empty (ARAM/custom)', () => {
      const self = makeParticipant({ teamPosition: '', teamId: 100 });
      const opponent = makeParticipant({
        puuid: 'opponent',
        teamId: 200,
        teamPosition: '',
      });

      const result = findLaneOpponent([self, opponent], self);

      expect(result).toBeNull();
    });

    it('should return null when no opponent with same teamPosition exists', () => {
      const self = makeParticipant({ puuid: 'self', teamId: 100, teamPosition: 'MIDDLE' });
      const other1 = makeParticipant({
        puuid: 'other1',
        teamId: 100,
        teamPosition: 'TOP',
      });
      const other2 = makeParticipant({
        puuid: 'other2',
        teamId: 200,
        teamPosition: 'TOP',
      });

      const result = findLaneOpponent([self, other1, other2], self);

      expect(result).toBeNull();
    });

    it('should return first matching opponent when multiple exist', () => {
      const self = makeParticipant({ puuid: 'self', teamId: 100, teamPosition: 'BOTTOM' });
      const opponent1 = makeParticipant({
        puuid: 'opponent1',
        teamId: 200,
        teamPosition: 'BOTTOM',
      });
      const opponent2 = makeParticipant({
        puuid: 'opponent2',
        teamId: 200,
        teamPosition: 'BOTTOM',
      });

      const result = findLaneOpponent([self, opponent1, opponent2], self);

      expect(result).toEqual(opponent1);
    });
  });

  describe('splitGamePhases', () => {
    const makeFrame = (timestamp: number): TimelineFrame => ({
      timestamp,
      participantFrames: [],
      events: [],
    });

    it('should split frames into early, mid, and late phases', () => {
      const frames = [
        makeFrame(1 * 60_000), // 1 min - early
        makeFrame(8 * 60_000), // 8 min - early
        makeFrame(14 * 60_000), // exactly 14 min - mid (not early)
        makeFrame(20 * 60_000), // 20 min - mid
        makeFrame(25 * 60_000), // exactly 25 min - late (not mid)
        makeFrame(30 * 60_000), // 30 min - late
      ];

      const result = splitGamePhases(frames);

      expect(result.early).toHaveLength(2);
      expect(result.early[0].timestamp).toBe(1 * 60_000);
      expect(result.early[1].timestamp).toBe(8 * 60_000);

      expect(result.mid).toHaveLength(2);
      expect(result.mid[0].timestamp).toBe(14 * 60_000);
      expect(result.mid[1].timestamp).toBe(20 * 60_000);

      expect(result.late).toHaveLength(2);
      expect(result.late[0].timestamp).toBe(25 * 60_000);
      expect(result.late[1].timestamp).toBe(30 * 60_000);
    });

    it('should handle frame exactly at EARLY_GAME_CUTOFF_MS (goes to mid, not early)', () => {
      const frames = [
        makeFrame(EARLY_GAME_CUTOFF_MS - 1),
        makeFrame(EARLY_GAME_CUTOFF_MS),
      ];

      const result = splitGamePhases(frames);

      expect(result.early).toHaveLength(1);
      expect(result.early[0].timestamp).toBe(EARLY_GAME_CUTOFF_MS - 1);

      expect(result.mid).toHaveLength(1);
      expect(result.mid[0].timestamp).toBe(EARLY_GAME_CUTOFF_MS);
    });

    it('should handle frame exactly at MID_GAME_CUTOFF_MS (goes to late, not mid)', () => {
      const frames = [
        makeFrame(MID_GAME_CUTOFF_MS - 1),
        makeFrame(MID_GAME_CUTOFF_MS),
      ];

      const result = splitGamePhases(frames);

      expect(result.mid).toHaveLength(1);
      expect(result.mid[0].timestamp).toBe(MID_GAME_CUTOFF_MS - 1);

      expect(result.late).toHaveLength(1);
      expect(result.late[0].timestamp).toBe(MID_GAME_CUTOFF_MS);
    });

    it('should return empty arrays when no frames match a phase', () => {
      const frames = [makeFrame(5 * 60_000)]; // only early

      const result = splitGamePhases(frames);

      expect(result.early).toHaveLength(1);
      expect(result.mid).toHaveLength(0);
      expect(result.late).toHaveLength(0);
    });
  });

  describe('computeLanePressure', () => {
    const makeCurvePoint = (overrides?: Partial<GoldCurvePoint>): GoldCurvePoint => ({
      timestamp: 0,
      totalGold: 0,
      xp: 0,
      level: 1,
      ...overrides,
    });

    it('should return zero averages for empty curves', () => {
      const result = computeLanePressure([], []);

      expect(result.averageGoldDiff).toBe(0);
      expect(result.averageXpDiff).toBe(0);
    });

    it('should compute average gold and xp differences when curves have data', () => {
      const selfCurve = [
        makeCurvePoint({ timestamp: 1 * 60_000, totalGold: 1000, xp: 500 }),
        makeCurvePoint({ timestamp: 2 * 60_000, totalGold: 2000, xp: 1000 }),
        makeCurvePoint({ timestamp: 3 * 60_000, totalGold: 3000, xp: 1500 }),
      ];

      const opponentCurve = [
        makeCurvePoint({ timestamp: 1 * 60_000, totalGold: 800, xp: 400 }),
        makeCurvePoint({ timestamp: 2 * 60_000, totalGold: 1800, xp: 900 }),
        makeCurvePoint({ timestamp: 3 * 60_000, totalGold: 2800, xp: 1400 }),
      ];

      const result = computeLanePressure(selfCurve, opponentCurve);

      // Gold diffs: 200, 200, 200 -> avg 200
      expect(result.averageGoldDiff).toBe(200);
      // Xp diffs: 100, 100, 100 -> avg 100
      expect(result.averageXpDiff).toBe(100);
    });

    it('should handle negative differences (opponent ahead)', () => {
      const selfCurve = [
        makeCurvePoint({ timestamp: 1 * 60_000, totalGold: 1000, xp: 500 }),
        makeCurvePoint({ timestamp: 2 * 60_000, totalGold: 1500, xp: 750 }),
      ];

      const opponentCurve = [
        makeCurvePoint({ timestamp: 1 * 60_000, totalGold: 1200, xp: 600 }),
        makeCurvePoint({ timestamp: 2 * 60_000, totalGold: 1800, xp: 900 }),
      ];

      const result = computeLanePressure(selfCurve, opponentCurve);

      // Gold diffs: -200, -300 -> avg -250
      expect(result.averageGoldDiff).toBe(-250);
      // Xp diffs: -100, -150 -> avg -125
      expect(result.averageXpDiff).toBe(-125);
    });

    it('should compute correct average with mixed favorable and unfavorable differences', () => {
      const selfCurve = [
        makeCurvePoint({ timestamp: 1 * 60_000, totalGold: 1000, xp: 500 }),
        makeCurvePoint({ timestamp: 2 * 60_000, totalGold: 2000, xp: 1000 }),
        makeCurvePoint({ timestamp: 3 * 60_000, totalGold: 2500, xp: 1200 }),
      ];

      const opponentCurve = [
        makeCurvePoint({ timestamp: 1 * 60_000, totalGold: 1200, xp: 550 }),
        makeCurvePoint({ timestamp: 2 * 60_000, totalGold: 1800, xp: 900 }),
        makeCurvePoint({ timestamp: 3 * 60_000, totalGold: 2700, xp: 1250 }),
      ];

      const result = computeLanePressure(selfCurve, opponentCurve);

      // Gold diffs: -200, 200, -200 -> sum -200, avg -200/3 ≈ -66.67
      expect(result.averageGoldDiff).toBeCloseTo(-200 / 3, 1);
      // Xp diffs: -50, 100, -50 -> sum 0, avg 0
      expect(result.averageXpDiff).toBeCloseTo(0, 1);
    });

    it('should handle single-point curves', () => {
      const selfCurve = [makeCurvePoint({ totalGold: 1500, xp: 750 })];
      const opponentCurve = [makeCurvePoint({ totalGold: 1300, xp: 700 })];

      const result = computeLanePressure(selfCurve, opponentCurve);

      expect(result.averageGoldDiff).toBe(200);
      expect(result.averageXpDiff).toBe(50);
    });
  });
});
