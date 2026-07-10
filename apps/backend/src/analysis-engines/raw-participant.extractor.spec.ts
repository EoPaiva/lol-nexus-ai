import { extractParticipantStats, extractTeamObjectives } from './raw-participant.extractor';
import { RiotMatchDto } from '../riot/riot-gateway.dto';

describe('raw-participant.extractor', () => {
  describe('extractParticipantStats', () => {
    it('should extract all fields from participant data', () => {
      const rawMatch: RiotMatchDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001', 'puuid-002'],
        },
        info: {
          participants: [
            {
              puuid: 'puuid-001',
              teamId: 100,
              teamPosition: 'MIDDLE',
              win: true,
              physicalDamageDealtToChampions: 5000,
              magicDamageDealtToChampions: 3000,
              trueDamageDealtToChampions: 500,
              totalDamageDealtToChampions: 8500,
              totalDamageTaken: 6000,
              damageSelfMitigated: 2000,
              damageDealtToBuildings: 1500,
              damageDealtToObjectives: 2500,
              damageDealtToTurrets: 1200,
              totalMinionsKilled: 250,
              neutralMinionsKilled: 30,
              wardsPlaced: 15,
              wardsKilled: 8,
              visionWardsBoughtInGame: 3,
              visionScore: 42,
              turretKills: 2,
              inhibitorKills: 1,
            },
          ] as Array<Record<string, unknown>>,
        },
      };

      const result = extractParticipantStats(rawMatch, 'puuid-001');

      expect(result).toEqual({
        puuid: 'puuid-001',
        teamId: 100,
        teamPosition: 'MIDDLE',
        win: true,
        physicalDamageDealtToChampions: 5000,
        magicDamageDealtToChampions: 3000,
        trueDamageDealtToChampions: 500,
        totalDamageDealtToChampions: 8500,
        totalDamageTaken: 6000,
        damageSelfMitigated: 2000,
        damageDealtToBuildings: 1500,
        damageDealtToObjectives: 2500,
        damageDealtToTurrets: 1200,
        totalMinionsKilled: 250,
        neutralMinionsKilled: 30,
        wardsPlaced: 15,
        wardsKilled: 8,
        visionWardsBoughtInGame: 3,
        visionScore: 42,
        turretKills: 2,
        inhibitorKills: 1,
      });
    });

    it('should use fallback 0 for missing numeric fields', () => {
      const rawMatch: RiotMatchDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001'],
        },
        info: {
          participants: [
            {
              puuid: 'puuid-001',
              teamId: 100,
              teamPosition: 'TOP',
              win: false,
              // Missing all numeric fields
            },
          ] as Array<Record<string, unknown>>,
        },
      };

      const result = extractParticipantStats(rawMatch, 'puuid-001');

      expect(result.puuid).toBe('puuid-001');
      expect(result.teamId).toBe(100);
      expect(result.physicalDamageDealtToChampions).toBe(0);
      expect(result.magicDamageDealtToChampions).toBe(0);
      expect(result.trueDamageDealtToChampions).toBe(0);
      expect(result.totalDamageDealtToChampions).toBe(0);
      expect(result.totalDamageTaken).toBe(0);
      expect(result.damageSelfMitigated).toBe(0);
      expect(result.damageDealtToBuildings).toBe(0);
      expect(result.damageDealtToObjectives).toBe(0);
      expect(result.damageDealtToTurrets).toBe(0);
      expect(result.totalMinionsKilled).toBe(0);
      expect(result.neutralMinionsKilled).toBe(0);
      expect(result.wardsPlaced).toBe(0);
      expect(result.wardsKilled).toBe(0);
      expect(result.visionWardsBoughtInGame).toBe(0);
      expect(result.visionScore).toBe(0);
      expect(result.turretKills).toBe(0);
      expect(result.inhibitorKills).toBe(0);
    });

    it('should throw error if participant puuid not found', () => {
      const rawMatch: RiotMatchDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001'],
        },
        info: {
          participants: [
            {
              puuid: 'puuid-001',
              teamId: 100,
              teamPosition: 'TOP',
              win: true,
            },
          ] as Array<Record<string, unknown>>,
        },
      };

      expect(() => extractParticipantStats(rawMatch, 'puuid-nonexistent')).toThrow(
        'Participant with puuid puuid-nonexistent not found in match',
      );
    });

    it('should handle multiple participants and extract the correct one', () => {
      const rawMatch: RiotMatchDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001', 'puuid-002', 'puuid-003'],
        },
        info: {
          participants: [
            {
              puuid: 'puuid-001',
              teamId: 100,
              teamPosition: 'TOP',
              win: true,
              totalMinionsKilled: 100,
            },
            {
              puuid: 'puuid-002',
              teamId: 100,
              teamPosition: 'JUNGLE',
              win: true,
              totalMinionsKilled: 50,
            },
            {
              puuid: 'puuid-003',
              teamId: 200,
              teamPosition: 'MIDDLE',
              win: false,
              totalMinionsKilled: 150,
            },
          ] as Array<Record<string, unknown>>,
        },
      };

      const result = extractParticipantStats(rawMatch, 'puuid-002');

      expect(result.puuid).toBe('puuid-002');
      expect(result.teamPosition).toBe('JUNGLE');
      expect(result.totalMinionsKilled).toBe(50);
    });
  });

  describe('extractTeamObjectives', () => {
    it('should extract all objective counts from team data', () => {
      const rawMatch: RiotMatchDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001'],
        },
        info: {
          teams: [
            {
              teamId: 100,
              win: true,
              objectives: {
                dragon: { kills: 3 },
                baron: { kills: 1 },
                riftHerald: { kills: 2 },
                tower: { kills: 8 },
                inhibitor: { kills: 1 },
              },
            },
          ] as Array<Record<string, unknown>>,
        },
      };

      const result = extractTeamObjectives(rawMatch, 100);

      expect(result).toEqual({
        teamId: 100,
        win: true,
        dragonKills: 3,
        baronKills: 1,
        riftHeraldKills: 2,
        towerKills: 8,
        inhibitorKills: 1,
      });
    });

    it('should use fallback 0 for missing objective counts', () => {
      const rawMatch: RiotMatchDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001'],
        },
        info: {
          teams: [
            {
              teamId: 100,
              win: false,
              objectives: {
                dragon: { kills: 0 },
                // Missing other objectives
              },
            },
          ] as Array<Record<string, unknown>>,
        },
      };

      const result = extractTeamObjectives(rawMatch, 100);

      expect(result.teamId).toBe(100);
      expect(result.dragonKills).toBe(0);
      expect(result.baronKills).toBe(0);
      expect(result.riftHeraldKills).toBe(0);
      expect(result.towerKills).toBe(0);
      expect(result.inhibitorKills).toBe(0);
    });

    it('should return zeroed objectives if team not found (ex.: Arena, sem objetivos classicos)', () => {
      const rawMatch: RiotMatchDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001'],
        },
        info: {
          teams: [
            {
              teamId: 100,
              win: true,
              objectives: {},
            },
          ] as Array<Record<string, unknown>>,
        },
      };

      const result = extractTeamObjectives(rawMatch, 200);

      expect(result).toEqual({
        teamId: 200,
        win: false,
        dragonKills: 0,
        baronKills: 0,
        riftHeraldKills: 0,
        towerKills: 0,
        inhibitorKills: 0,
      });
    });

    it('should handle multiple teams and extract the correct one', () => {
      const rawMatch: RiotMatchDto = {
        metadata: {
          matchId: 'match123',
          participants: ['puuid-001', 'puuid-002'],
        },
        info: {
          teams: [
            {
              teamId: 100,
              win: true,
              objectives: {
                dragon: { kills: 4 },
                baron: { kills: 2 },
                riftHerald: { kills: 1 },
                tower: { kills: 10 },
                inhibitor: { kills: 2 },
              },
            },
            {
              teamId: 200,
              win: false,
              objectives: {
                dragon: { kills: 0 },
                baron: { kills: 0 },
                riftHerald: { kills: 0 },
                tower: { kills: 2 },
                inhibitor: { kills: 0 },
              },
            },
          ] as Array<Record<string, unknown>>,
        },
      };

      const result = extractTeamObjectives(rawMatch, 200);

      expect(result.teamId).toBe(200);
      expect(result.win).toBe(false);
      expect(result.dragonKills).toBe(0);
      expect(result.towerKills).toBe(2);
    });
  });
});
