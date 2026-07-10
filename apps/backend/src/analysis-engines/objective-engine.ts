import { RawTeamObjectives, TimelineEvent } from './raw-match.types';

export function summarizeTeamObjectives(objectives: RawTeamObjectives): {
  dragons: number;
  barons: number;
  heralds: number;
  towers: number;
  inhibitors: number;
} {
  return {
    dragons: objectives.dragonKills,
    barons: objectives.baronKills,
    heralds: objectives.riftHeraldKills,
    towers: objectives.towerKills,
    inhibitors: objectives.inhibitorKills,
  };
}

export function countObjectiveParticipation(
  events: TimelineEvent[],
  participantId: number,
): {
  dragonsSecured: number;
  baronsSecured: number;
  heraldsSecured: number;
  towersSecured: number;
} {
  let dragonsSecured = 0;
  let baronsSecured = 0;
  let heraldsSecured = 0;
  let towersSecured = 0;

  for (const event of events) {
    if (
      event.type === 'ELITE_MONSTER_KILL' &&
      event.killerId === participantId
    ) {
      if (event.monsterType === 'DRAGON') {
        dragonsSecured += 1;
      } else if (event.monsterType === 'BARON_NASHOR') {
        baronsSecured += 1;
      } else if (event.monsterType === 'RIFTHERALD') {
        heraldsSecured += 1;
      }
    } else if (
      event.type === 'BUILDING_KILL' &&
      event.killerId === participantId &&
      event.buildingType === 'TOWER_BUILDING'
    ) {
      towersSecured += 1;
    }
  }

  return {
    dragonsSecured,
    baronsSecured,
    heraldsSecured,
    towersSecured,
  };
}

export function hasSoul(objectives: RawTeamObjectives): boolean {
  return objectives.dragonKills >= 4;
}
