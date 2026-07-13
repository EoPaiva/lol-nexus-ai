export type Trend = 'up' | 'down' | 'stable';

export interface ComparisonResult {
  sampleSize: number;
  kda: { average: number; trend: Trend };
  csPerMin: { average: number; trend: Trend };
  goldPerMin: { average: number; trend: Trend };
  visionScore: { average: number; trend: Trend };
}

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

export interface ConsistencyResult {
  hasEnoughData: boolean;
  index: number | null;
}

export type PerformanceTrend =
  | 'subindo'
  | 'caindo'
  | 'estavel'
  | 'oscilando'
  | 'dados_insuficientes';

export interface TrendResult {
  classification: PerformanceTrend;
  delta: number;
}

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

export interface GoldCurvePoint {
  timestamp: number;
  totalGold: number;
  xp: number;
  level: number;
}

export interface DamageDistribution {
  physical: number;
  magic: number;
  true: number;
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

export interface MatchesQuery {
  queueId?: number;
  result?: 'win' | 'loss';
  champion?: string;
  page?: number;
  pageSize?: number;
}
