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
