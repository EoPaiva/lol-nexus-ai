import { computeDamageDistribution, computeDamagePerMin, computeMitigationRatio, computeObjectiveDamageShare } from './damage-engine';
import type { RawParticipantStats } from './raw-match.types';

describe('DamageEngine', () => {
  describe('computeDamageDistribution', () => {
    it('should return zero distribution when total damage is 0', () => {
      const stats: RawParticipantStats = {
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
      };

      const result = computeDamageDistribution(stats);

      expect(result.physical).toBe(0);
      expect(result.magic).toBe(0);
      expect(result.true).toBe(0);
    });

    it('should compute correct proportions when damage is split equally', () => {
      const stats: RawParticipantStats = {
        puuid: 'test-puuid',
        teamId: 100,
        teamPosition: 'TOP',
        win: true,
        physicalDamageDealtToChampions: 300,
        magicDamageDealtToChampions: 300,
        trueDamageDealtToChampions: 300,
        totalDamageDealtToChampions: 900,
        totalDamageTaken: 500,
        damageSelfMitigated: 100,
        damageDealtToBuildings: 50,
        damageDealtToObjectives: 75,
        damageDealtToTurrets: 0,
        totalMinionsKilled: 150,
        neutralMinionsKilled: 10,
        wardsPlaced: 5,
        wardsKilled: 2,
        visionWardsBoughtInGame: 1,
        visionScore: 25,
        turretKills: 0,
        inhibitorKills: 0,
      };

      const result = computeDamageDistribution(stats);

      expect(result.physical).toBeCloseTo(1 / 3, 5);
      expect(result.magic).toBeCloseTo(1 / 3, 5);
      expect(result.true).toBeCloseTo(1 / 3, 5);
    });

    it('should compute correct proportions with predominant physical damage', () => {
      const stats: RawParticipantStats = {
        puuid: 'test-puuid',
        teamId: 100,
        teamPosition: 'BOTTOM',
        win: false,
        physicalDamageDealtToChampions: 8000,
        magicDamageDealtToChampions: 1000,
        trueDamageDealtToChampions: 1000,
        totalDamageDealtToChampions: 10000,
        totalDamageTaken: 2000,
        damageSelfMitigated: 300,
        damageDealtToBuildings: 200,
        damageDealtToObjectives: 500,
        damageDealtToTurrets: 100,
        totalMinionsKilled: 250,
        neutralMinionsKilled: 5,
        wardsPlaced: 10,
        wardsKilled: 3,
        visionWardsBoughtInGame: 2,
        visionScore: 40,
        turretKills: 1,
        inhibitorKills: 0,
      };

      const result = computeDamageDistribution(stats);

      expect(result.physical).toBeCloseTo(0.8, 5);
      expect(result.magic).toBeCloseTo(0.1, 5);
      expect(result.true).toBeCloseTo(0.1, 5);
    });

    it('should ensure distribution proportions sum to 1', () => {
      const stats: RawParticipantStats = {
        puuid: 'test-puuid',
        teamId: 200,
        teamPosition: 'JUNGLE',
        win: true,
        physicalDamageDealtToChampions: 2500,
        magicDamageDealtToChampions: 3500,
        trueDamageDealtToChampions: 2000,
        totalDamageDealtToChampions: 8000,
        totalDamageTaken: 1500,
        damageSelfMitigated: 400,
        damageDealtToBuildings: 150,
        damageDealtToObjectives: 300,
        damageDealtToTurrets: 50,
        totalMinionsKilled: 120,
        neutralMinionsKilled: 30,
        wardsPlaced: 15,
        wardsKilled: 5,
        visionWardsBoughtInGame: 3,
        visionScore: 50,
        turretKills: 2,
        inhibitorKills: 1,
      };

      const result = computeDamageDistribution(stats);
      const sum = result.physical + result.magic + result.true;

      expect(sum).toBeCloseTo(1, 5);
    });
  });

  describe('computeDamagePerMin', () => {
    it('should compute damage per minute correctly for standard game duration', () => {
      const totalDamage = 10000;
      const gameDurationSeconds = 1800; // 30 minutes

      const result = computeDamagePerMin(totalDamage, gameDurationSeconds);

      expect(result).toBeCloseTo(333.333, 2);
    });

    it('should compute damage per minute for short game', () => {
      const totalDamage = 5000;
      const gameDurationSeconds = 900; // 15 minutes

      const result = computeDamagePerMin(totalDamage, gameDurationSeconds);

      expect(result).toBeCloseTo(333.333, 2);
    });

    it('should compute damage per minute for long game', () => {
      const totalDamage = 20000;
      const gameDurationSeconds = 3600; // 60 minutes

      const result = computeDamagePerMin(totalDamage, gameDurationSeconds);

      expect(result).toBeCloseTo(333.333, 2);
    });

    it('should handle zero damage', () => {
      const totalDamage = 0;
      const gameDurationSeconds = 1800;

      const result = computeDamagePerMin(totalDamage, gameDurationSeconds);

      expect(result).toBe(0);
    });

    it('should handle very short game duration', () => {
      const totalDamage = 100;
      const gameDurationSeconds = 60;

      const result = computeDamagePerMin(totalDamage, gameDurationSeconds);

      expect(result).toBeCloseTo(100, 2);
    });
  });

  describe('computeMitigationRatio', () => {
    it('should return 0 when both mitigated and taken are 0', () => {
      const result = computeMitigationRatio(0, 0);

      expect(result).toBe(0);
      expect(isNaN(result)).toBe(false);
    });

    it('should compute correct ratio when only mitigated damage exists', () => {
      const damageMitigated = 500;
      const damageTaken = 0;

      const result = computeMitigationRatio(damageMitigated, damageTaken);

      expect(result).toBeCloseTo(1, 5);
    });

    it('should compute correct ratio with equal mitigated and taken damage', () => {
      const damageMitigated = 1000;
      const damageTaken = 1000;

      const result = computeMitigationRatio(damageMitigated, damageTaken);

      expect(result).toBeCloseTo(0.5, 5);
    });

    it('should compute correct ratio with predominant mitigated damage', () => {
      const damageMitigated = 2000;
      const damageTaken = 1000;

      const result = computeMitigationRatio(damageMitigated, damageTaken);

      expect(result).toBeCloseTo(2 / 3, 5);
    });

    it('should compute correct ratio with predominantly taken damage', () => {
      const damageMitigated = 500;
      const damageTaken = 2500;

      const result = computeMitigationRatio(damageMitigated, damageTaken);

      expect(result).toBeCloseTo(500 / 3000, 5);
    });
  });

  describe('computeObjectiveDamageShare', () => {
    it('should return 0 when team total is 0', () => {
      const participantDamage = 500;
      const teamTotalDamage = 0;

      const result = computeObjectiveDamageShare(participantDamage, teamTotalDamage);

      expect(result).toBe(0);
      expect(isNaN(result)).toBe(false);
    });

    it('should return 0 when both participant and team total are 0', () => {
      const result = computeObjectiveDamageShare(0, 0);

      expect(result).toBe(0);
      expect(isNaN(result)).toBe(false);
    });

    it('should compute correct share when participant equals team total', () => {
      const participantDamage = 2000;
      const teamTotalDamage = 2000;

      const result = computeObjectiveDamageShare(participantDamage, teamTotalDamage);

      expect(result).toBeCloseTo(1, 5);
    });

    it('should compute correct share when participant is half of team total', () => {
      const participantDamage = 1000;
      const teamTotalDamage = 2000;

      const result = computeObjectiveDamageShare(participantDamage, teamTotalDamage);

      expect(result).toBeCloseTo(0.5, 5);
    });

    it('should compute correct share when participant is less than team total', () => {
      const participantDamage = 1500;
      const teamTotalDamage = 5000;

      const result = computeObjectiveDamageShare(participantDamage, teamTotalDamage);

      expect(result).toBeCloseTo(0.3, 5);
    });

    it('should handle participant damage greater than team total', () => {
      const participantDamage = 3000;
      const teamTotalDamage = 2000;

      const result = computeObjectiveDamageShare(participantDamage, teamTotalDamage);

      expect(result).toBeCloseTo(1.5, 5);
    });
  });
});
