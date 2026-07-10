export interface RawParticipantStats {
  puuid: string;
  teamId: number;
  teamPosition: string;
  win: boolean;
  physicalDamageDealtToChampions: number;
  magicDamageDealtToChampions: number;
  trueDamageDealtToChampions: number;
  totalDamageDealtToChampions: number;
  totalDamageTaken: number;
  damageSelfMitigated: number;
  damageDealtToBuildings: number;
  damageDealtToObjectives: number;
  damageDealtToTurrets: number;
  totalMinionsKilled: number;
  neutralMinionsKilled: number;
  wardsPlaced: number;
  wardsKilled: number;
  visionWardsBoughtInGame: number;
  visionScore: number;
  turretKills: number;
  inhibitorKills: number;
}

export interface RawTeamObjectives {
  teamId: number;
  win: boolean;
  dragonKills: number;
  baronKills: number;
  riftHeraldKills: number;
  towerKills: number;
  inhibitorKills: number;
}

export type TimelineEvent =
  | {
      type: 'CHAMPION_KILL';
      timestamp: number;
      killerId: number;
      victimId: number;
      assistingParticipantIds: number[];
      position: { x: number; y: number };
    }
  | {
      type: 'ELITE_MONSTER_KILL';
      timestamp: number;
      killerId: number;
      monsterType: string;
      monsterSubType?: string;
      position: { x: number; y: number };
    }
  | {
      type: 'BUILDING_KILL';
      timestamp: number;
      killerId: number;
      buildingType: string;
      laneType: string;
      towerType?: string;
      position: { x: number; y: number };
    }
  | {
      type: 'WARD_PLACED';
      timestamp: number;
      creatorId: number;
      wardType: string;
    }
  | {
      type: 'WARD_KILL';
      timestamp: number;
      killerId: number;
      wardType: string;
    };

export interface TimelineParticipantFrame {
  participantId: number;
  totalGold: number;
  currentGold: number;
  level: number;
  xp: number;
  minionsKilled: number;
  jungleMinionsKilled: number;
  position: { x: number; y: number } | null;
}

export interface TimelineFrame {
  timestamp: number;
  participantFrames: TimelineParticipantFrame[];
  events: TimelineEvent[];
}
