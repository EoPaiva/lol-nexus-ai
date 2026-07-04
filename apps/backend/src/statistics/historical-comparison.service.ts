import { Injectable } from '@nestjs/common';
import { MatchParticipantRepository } from '../match-participants/match-participant.repository';
import {
  computeKda,
  computeCsPerMin,
  computeGoldPerMin,
  computeTrend,
  Trend,
} from './statistics-engine';

const HISTORY_SAMPLE_SIZE = 10;

export interface ComparisonResult {
  sampleSize: number;
  kda: { average: number; trend: Trend };
  csPerMin: { average: number; trend: Trend };
  goldPerMin: { average: number; trend: Trend };
  visionScore: { average: number; trend: Trend };
}

@Injectable()
export class HistoricalComparisonService {
  constructor(
    private readonly matchParticipants: MatchParticipantRepository,
  ) {}

  async compare(
    riotAccountId: string,
    currentMatchId: string,
    current: {
      kda: number;
      csPerMin: number;
      goldPerMin: number;
      visionScore: number;
    },
  ): Promise<ComparisonResult | null> {
    const history = await this.matchParticipants.findRecentByRiotAccountId(
      riotAccountId,
      currentMatchId,
      HISTORY_SAMPLE_SIZE,
    );

    if (history.length === 0) {
      return null;
    }

    // Calculate historical averages
    let kdaSum = 0;
    let csPerMinSum = 0;
    let goldPerMinSum = 0;
    let visionScoreSum = 0;

    for (const row of history) {
      kdaSum += computeKda(row.kills, row.deaths, row.assists);
      csPerMinSum += computeCsPerMin(row.cs, row.match.gameDuration);
      goldPerMinSum += computeGoldPerMin(row.goldEarned, row.match.gameDuration);
      visionScoreSum += row.visionScore;
    }

    const sampleSize = history.length;
    const averageKda = kdaSum / sampleSize;
    const averageCsPerMin = csPerMinSum / sampleSize;
    const averageGoldPerMin = goldPerMinSum / sampleSize;
    const averageVisionScore = visionScoreSum / sampleSize;

    return {
      sampleSize,
      kda: {
        average: averageKda,
        trend: computeTrend(current.kda, averageKda),
      },
      csPerMin: {
        average: averageCsPerMin,
        trend: computeTrend(current.csPerMin, averageCsPerMin),
      },
      goldPerMin: {
        average: averageGoldPerMin,
        trend: computeTrend(current.goldPerMin, averageGoldPerMin),
      },
      visionScore: {
        average: averageVisionScore,
        trend: computeTrend(current.visionScore, averageVisionScore),
      },
    };
  }
}
