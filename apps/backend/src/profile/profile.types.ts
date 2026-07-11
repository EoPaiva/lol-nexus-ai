export interface MatchHistoryEntry {
  matchId: string;
  queueId: number;
  gameDuration: number; // seconds
  gameCreation: Date;
  championId: number;
  championName: string;
  lane: string; // 'TOP' | 'JUNGLE' | 'MIDDLE' | 'BOTTOM' | 'UTILITY' | '' (ARAM/custom)
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  cs: number;
  goldEarned: number;
  visionScore: number;
  teamKills: number; // soma de kills de todo o time nesta partida (para KP)
}
