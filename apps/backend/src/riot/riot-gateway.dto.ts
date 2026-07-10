export interface RiotAccountDto {
  puuid: string;
  gameName: string;
  tagLine: string;
}

export interface RiotMatchDto {
  metadata: {
    matchId: string;
    participants: string[];
  };
  info: Record<string, unknown>;
}

export interface RiotLeagueEntryDto {
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
}

export interface RiotMatchTimelineDto {
  metadata: {
    matchId: string;
    participants: string[];
  };
  info: {
    frameInterval: number;
    frames: Array<Record<string, unknown>>;
  };
}
