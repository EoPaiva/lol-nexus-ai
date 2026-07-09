import { ComparisonResult } from '../statistics/historical-comparison.service';
import { PostGameReportDto } from '../post-game-report/post-game-report.dto';

export interface CoachContext {
  championName: string;
  gameVersion: string;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  kda: number;
  csPerMin: number;
  goldPerMin: number;
  visionScore: number;
  killParticipation: number;
  comparison: ComparisonResult | null;
  recentSummaries: string[];
}

export function buildCoachContext(
  report: PostGameReportDto,
  gameVersion: string,
  recentSummaries: string[],
): CoachContext {
  return {
    championName: report.championName,
    gameVersion,
    win: report.win,
    kills: report.kills,
    deaths: report.deaths,
    assists: report.assists,
    kda: report.kda,
    csPerMin: report.csPerMin,
    goldPerMin: report.goldPerMin,
    visionScore: report.visionScore,
    killParticipation: report.killParticipation,
    comparison: report.comparison,
    recentSummaries,
  };
}
