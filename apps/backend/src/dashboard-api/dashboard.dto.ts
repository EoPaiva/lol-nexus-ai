import { ConsistencyResult } from '../profile/consistency-engine';
import { TrendResult } from '../profile/trend-engine';
import { PostGameReportDto } from '../post-game-report/post-game-report.dto';

export interface DashboardAccountDto {
  id: string;
  gameName: string;
  tagLine: string;
  region: string;
  profileIconUrl: string | null;
}

export interface DashboardRankedDto {
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
}

export interface DashboardPerformanceDto {
  avgScore: number;
  consistency: ConsistencyResult;
  trend: TrendResult;
}

export interface DashboardSummaryDto {
  account: DashboardAccountDto;
  matchesPlayed: number;
  winratePct: number;
  ranked: DashboardRankedDto[];
  performance: DashboardPerformanceDto | null;
  lastMatch: PostGameReportDto | null;
}
