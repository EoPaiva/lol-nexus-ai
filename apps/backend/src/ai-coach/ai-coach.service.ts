import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CoachAdviceRepository } from '../coach-advice/coach-advice.repository';
import { PostGameReportService } from '../post-game-report/post-game-report.service';
import { MatchRepository } from '../matches/match.repository';
import { ClaudeGatewayService } from './claude-gateway.service';
import { buildCoachContext } from './context-builder';
import { buildCoachPrompt } from './prompt-builder';
import { parseCoachAnalysis } from './coach-response.parser';
import { CoachAnalysisDto } from './coach-analysis.dto';
import { RECENT_SUMMARIES_LIMIT, MAX_SUMMARY_LENGTH } from './ai-coach.constants';

@Injectable()
export class AiCoachService {
  constructor(
    private readonly coachAdvice: CoachAdviceRepository,
    private readonly postGameReport: PostGameReportService,
    private readonly matchRepository: MatchRepository,
    private readonly claudeGateway: ClaudeGatewayService,
  ) {}

  async analyzeMatch(matchId: string, riotAccountId: string): Promise<CoachAnalysisDto> {
    const cached = await this.coachAdvice.findByMatchAndAccount(matchId, riotAccountId);
    if (cached) {
      return cached.analysis as unknown as CoachAnalysisDto;
    }

    const report = await this.postGameReport.buildReport(matchId, riotAccountId);
    const match = await this.matchRepository.findById(matchId);
    if (!match) {
      throw new Error(`Match not found: ${matchId}`);
    }

    const recentSummaries = await this.coachAdvice.findRecentSummaries(
      riotAccountId,
      matchId,
      RECENT_SUMMARIES_LIMIT,
    );

    const context = buildCoachContext(report, match.gameVersion, recentSummaries);
    const prompt = buildCoachPrompt(context);
    const rawText = await this.claudeGateway.generateAnalysis(prompt);
    const analysis = parseCoachAnalysis(matchId, rawText);

    await this.coachAdvice.create({
      riotAccountId,
      matchId,
      summary: analysis.summary.slice(0, MAX_SUMMARY_LENGTH),
      analysis: analysis as unknown as Prisma.InputJsonValue,
    });

    return analysis;
  }
}
