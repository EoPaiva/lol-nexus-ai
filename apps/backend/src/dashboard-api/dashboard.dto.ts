import { ConsistencyResult } from '../profile/consistency-engine';
import { TrendResult } from '../profile/trend-engine';
import { PostGameReportDto } from '../post-game-report/post-game-report.dto';
import { GoldCurvePoint } from '../analysis-engines/gold-engine';
import { DamageDistribution } from '../analysis-engines/damage-engine';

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

export interface DashboardMatchItemDto {
  matchId: string;
  championId: number;
  championName: string;
  lane: string;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  kda: number;
  csPerMin: number;
  queueId: number;
  queueLabel: string;
  gameCreation: string;
  gameDurationSeconds: number;
}

export interface DashboardMatchesPageDto {
  items: DashboardMatchItemDto[];
  total: number;
  page: number;
  pageSize: number;
}

export interface DashboardTeamfightDto {
  startTimestamp: number;
  endTimestamp: number;
  kills: number;
  participated: boolean;
  killsByTeam: Record<number, number>;
}

export interface DashboardTimelineDto {
  goldCurve: GoldCurvePoint[];
  csCurve: Array<{ timestamp: number; cs: number }>;
  damageDistribution: DamageDistribution;
  teamfights: DashboardTeamfightDto[];
  objectives: {
    dragons: number;
    barons: number;
    heralds: number;
    towers: number;
    inhibitors: number;
    soul: boolean;
  };
}

export interface DashboardMatchDetailDto {
  report: PostGameReportDto;
  gameCreation: string;
  gameDurationSeconds: number;
  queueLabel: string;
  timeline: DashboardTimelineDto | null;
  coachAnalysis: {
    summary: string;
    mistakes: string[];
    strengths: string[];
    nextSteps: string[];
  } | null;
}

export interface MatchesFilter {
  queueId?: number;
  result?: 'win' | 'loss';
  champion?: string;
  page: number;
  pageSize: number;
}
