import { ComparisonResult } from '../statistics/historical-comparison.service';

export interface PostGameReportDto {
  matchId: string;
  win: boolean;
  championName: string;
  summonerName: string;
  profileIconUrl: string;
  kills: number;
  deaths: number;
  assists: number;
  kda: number;
  csPerMin: number;
  goldPerMin: number;
  visionScore: number;
  killParticipation: number;
  largestKillingSpree: number;
  comparison: ComparisonResult | null;
}
