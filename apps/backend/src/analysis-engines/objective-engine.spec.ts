import { RawTeamObjectives, TimelineEvent } from './raw-match.types';
import { summarizeTeamObjectives, countObjectiveParticipation, hasSoul } from './objective-engine';

describe('ObjectiveEngine', () => {
  describe('summarizeTeamObjectives', () => {
    it('should map all objective fields correctly', () => {
      const objectives: RawTeamObjectives = {
        teamId: 100,
        win: true,
        dragonKills: 3,
        baronKills: 2,
        riftHeraldKills: 1,
        towerKills: 5,
        inhibitorKills: 1,
      };

      const result = summarizeTeamObjectives(objectives);

      expect(result).toEqual({
        dragons: 3,
        barons: 2,
        heralds: 1,
        towers: 5,
        inhibitors: 1,
      });
    });

    it('should handle zero values', () => {
      const objectives: RawTeamObjectives = {
        teamId: 100,
        win: false,
        dragonKills: 0,
        baronKills: 0,
        riftHeraldKills: 0,
        towerKills: 0,
        inhibitorKills: 0,
      };

      const result = summarizeTeamObjectives(objectives);

      expect(result).toEqual({
        dragons: 0,
        barons: 0,
        heralds: 0,
        towers: 0,
        inhibitors: 0,
      });
    });

    it('should handle high values', () => {
      const objectives: RawTeamObjectives = {
        teamId: 100,
        win: true,
        dragonKills: 10,
        baronKills: 8,
        riftHeraldKills: 5,
        towerKills: 50,
        inhibitorKills: 3,
      };

      const result = summarizeTeamObjectives(objectives);

      expect(result).toEqual({
        dragons: 10,
        barons: 8,
        heralds: 5,
        towers: 50,
        inhibitors: 3,
      });
    });
  });

  describe('countObjectiveParticipation', () => {
    it('should count dragon kills for the participant', () => {
      const events: TimelineEvent[] = [
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 1000,
          killerId: 1,
          monsterType: 'DRAGON',
          position: { x: 100, y: 100 },
        },
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 2000,
          killerId: 1,
          monsterType: 'DRAGON',
          position: { x: 100, y: 100 },
        },
      ];

      const result = countObjectiveParticipation(events, 1);

      expect(result.dragonsSecured).toBe(2);
      expect(result.baronsSecured).toBe(0);
      expect(result.heraldsSecured).toBe(0);
      expect(result.towersSecured).toBe(0);
    });

    it('should count baron kills for the participant', () => {
      const events: TimelineEvent[] = [
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 1000,
          killerId: 2,
          monsterType: 'BARON_NASHOR',
          position: { x: 100, y: 100 },
        },
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 2000,
          killerId: 2,
          monsterType: 'BARON_NASHOR',
          position: { x: 100, y: 100 },
        },
      ];

      const result = countObjectiveParticipation(events, 2);

      expect(result.baronsSecured).toBe(2);
      expect(result.dragonsSecured).toBe(0);
      expect(result.heraldsSecured).toBe(0);
      expect(result.towersSecured).toBe(0);
    });

    it('should count herald kills for the participant', () => {
      const events: TimelineEvent[] = [
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 1000,
          killerId: 3,
          monsterType: 'RIFTHERALD',
          position: { x: 100, y: 100 },
        },
      ];

      const result = countObjectiveParticipation(events, 3);

      expect(result.heraldsSecured).toBe(1);
      expect(result.dragonsSecured).toBe(0);
      expect(result.baronsSecured).toBe(0);
      expect(result.towersSecured).toBe(0);
    });

    it('should count tower kills for the participant', () => {
      const events: TimelineEvent[] = [
        {
          type: 'BUILDING_KILL',
          timestamp: 1000,
          killerId: 4,
          buildingType: 'TOWER_BUILDING',
          laneType: 'MID_LANE',
          position: { x: 100, y: 100 },
        },
        {
          type: 'BUILDING_KILL',
          timestamp: 2000,
          killerId: 4,
          buildingType: 'TOWER_BUILDING',
          laneType: 'BOT_LANE',
          position: { x: 100, y: 100 },
        },
        {
          type: 'BUILDING_KILL',
          timestamp: 3000,
          killerId: 4,
          buildingType: 'TOWER_BUILDING',
          laneType: 'TOP_LANE',
          position: { x: 100, y: 100 },
        },
      ];

      const result = countObjectiveParticipation(events, 4);

      expect(result.towersSecured).toBe(3);
      expect(result.dragonsSecured).toBe(0);
      expect(result.baronsSecured).toBe(0);
      expect(result.heraldsSecured).toBe(0);
    });

    it('should not count tower kills when buildingType is not TOWER_BUILDING', () => {
      const events: TimelineEvent[] = [
        {
          type: 'BUILDING_KILL',
          timestamp: 1000,
          killerId: 4,
          buildingType: 'INHIBITOR_BUILDING',
          laneType: 'MID_LANE',
          position: { x: 100, y: 100 },
        },
        {
          type: 'BUILDING_KILL',
          timestamp: 2000,
          killerId: 4,
          buildingType: 'TOWER_BUILDING',
          laneType: 'BOT_LANE',
          position: { x: 100, y: 100 },
        },
      ];

      const result = countObjectiveParticipation(events, 4);

      expect(result.towersSecured).toBe(1);
    });

    it('should not count objectives killed by different participant', () => {
      const events: TimelineEvent[] = [
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 1000,
          killerId: 5,
          monsterType: 'DRAGON',
          position: { x: 100, y: 100 },
        },
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 2000,
          killerId: 1,
          monsterType: 'DRAGON',
          position: { x: 100, y: 100 },
        },
      ];

      const result = countObjectiveParticipation(events, 1);

      expect(result.dragonsSecured).toBe(1);
    });

    it('should not count objectives killed by different participant for baron', () => {
      const events: TimelineEvent[] = [
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 1000,
          killerId: 2,
          monsterType: 'BARON_NASHOR',
          position: { x: 100, y: 100 },
        },
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 2000,
          killerId: 3,
          monsterType: 'BARON_NASHOR',
          position: { x: 100, y: 100 },
        },
      ];

      const result = countObjectiveParticipation(events, 2);

      expect(result.baronsSecured).toBe(1);
    });

    it('should not count towers killed by different participant', () => {
      const events: TimelineEvent[] = [
        {
          type: 'BUILDING_KILL',
          timestamp: 1000,
          killerId: 2,
          buildingType: 'TOWER_BUILDING',
          laneType: 'MID_LANE',
          position: { x: 100, y: 100 },
        },
        {
          type: 'BUILDING_KILL',
          timestamp: 2000,
          killerId: 4,
          buildingType: 'TOWER_BUILDING',
          laneType: 'BOT_LANE',
          position: { x: 100, y: 100 },
        },
      ];

      const result = countObjectiveParticipation(events, 4);

      expect(result.towersSecured).toBe(1);
    });

    it('should count mixed objectives correctly', () => {
      const events: TimelineEvent[] = [
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 1000,
          killerId: 1,
          monsterType: 'DRAGON',
          position: { x: 100, y: 100 },
        },
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 2000,
          killerId: 1,
          monsterType: 'BARON_NASHOR',
          position: { x: 100, y: 100 },
        },
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 3000,
          killerId: 1,
          monsterType: 'RIFTHERALD',
          position: { x: 100, y: 100 },
        },
        {
          type: 'BUILDING_KILL',
          timestamp: 4000,
          killerId: 1,
          buildingType: 'TOWER_BUILDING',
          laneType: 'MID_LANE',
          position: { x: 100, y: 100 },
        },
        {
          type: 'CHAMPION_KILL',
          timestamp: 5000,
          killerId: 1,
          victimId: 6,
          assistingParticipantIds: [],
          position: { x: 100, y: 100 },
        },
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 6000,
          killerId: 1,
          monsterType: 'DRAGON',
          position: { x: 100, y: 100 },
        },
      ];

      const result = countObjectiveParticipation(events, 1);

      expect(result.dragonsSecured).toBe(2);
      expect(result.baronsSecured).toBe(1);
      expect(result.heraldsSecured).toBe(1);
      expect(result.towersSecured).toBe(1);
    });

    it('should handle empty event array', () => {
      const events: TimelineEvent[] = [];

      const result = countObjectiveParticipation(events, 1);

      expect(result).toEqual({
        dragonsSecured: 0,
        baronsSecured: 0,
        heraldsSecured: 0,
        towersSecured: 0,
      });
    });

    it('should handle multiple participants with different objectives', () => {
      const events: TimelineEvent[] = [
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 1000,
          killerId: 1,
          monsterType: 'DRAGON',
          position: { x: 100, y: 100 },
        },
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 2000,
          killerId: 2,
          monsterType: 'DRAGON',
          position: { x: 100, y: 100 },
        },
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 3000,
          killerId: 3,
          monsterType: 'DRAGON',
          position: { x: 100, y: 100 },
        },
        {
          type: 'ELITE_MONSTER_KILL',
          timestamp: 4000,
          killerId: 1,
          monsterType: 'BARON_NASHOR',
          position: { x: 100, y: 100 },
        },
      ];

      const result1 = countObjectiveParticipation(events, 1);
      const result2 = countObjectiveParticipation(events, 2);
      const result3 = countObjectiveParticipation(events, 3);

      expect(result1).toEqual({
        dragonsSecured: 1,
        baronsSecured: 1,
        heraldsSecured: 0,
        towersSecured: 0,
      });

      expect(result2).toEqual({
        dragonsSecured: 1,
        baronsSecured: 0,
        heraldsSecured: 0,
        towersSecured: 0,
      });

      expect(result3).toEqual({
        dragonsSecured: 1,
        baronsSecured: 0,
        heraldsSecured: 0,
        towersSecured: 0,
      });
    });
  });

  describe('hasSoul', () => {
    it('should return false when dragonKills is 3', () => {
      const objectives: RawTeamObjectives = {
        teamId: 100,
        win: true,
        dragonKills: 3,
        baronKills: 0,
        riftHeraldKills: 0,
        towerKills: 0,
        inhibitorKills: 0,
      };

      expect(hasSoul(objectives)).toBe(false);
    });

    it('should return true when dragonKills is 4', () => {
      const objectives: RawTeamObjectives = {
        teamId: 100,
        win: true,
        dragonKills: 4,
        baronKills: 0,
        riftHeraldKills: 0,
        towerKills: 0,
        inhibitorKills: 0,
      };

      expect(hasSoul(objectives)).toBe(true);
    });

    it('should return true when dragonKills is 5', () => {
      const objectives: RawTeamObjectives = {
        teamId: 100,
        win: true,
        dragonKills: 5,
        baronKills: 0,
        riftHeraldKills: 0,
        towerKills: 0,
        inhibitorKills: 0,
      };

      expect(hasSoul(objectives)).toBe(true);
    });

    it('should return false when dragonKills is 0', () => {
      const objectives: RawTeamObjectives = {
        teamId: 100,
        win: false,
        dragonKills: 0,
        baronKills: 0,
        riftHeraldKills: 0,
        towerKills: 0,
        inhibitorKills: 0,
      };

      expect(hasSoul(objectives)).toBe(false);
    });

    it('should return true when dragonKills is high', () => {
      const objectives: RawTeamObjectives = {
        teamId: 100,
        win: true,
        dragonKills: 10,
        baronKills: 0,
        riftHeraldKills: 0,
        towerKills: 0,
        inhibitorKills: 0,
      };

      expect(hasSoul(objectives)).toBe(true);
    });
  });
});
