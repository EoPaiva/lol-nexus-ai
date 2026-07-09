import { Module } from '@nestjs/common';
import { ClaudeGatewayService } from './claude-gateway.service';
import { AiCoachService } from './ai-coach.service';
import { CoachAdviceModule } from '../coach-advice/coach-advice.module';
import { PostGameReportModule } from '../post-game-report/post-game-report.module';
import { MatchesModule } from '../matches/matches.module';

@Module({
  imports: [CoachAdviceModule, PostGameReportModule, MatchesModule],
  providers: [ClaudeGatewayService, AiCoachService],
  exports: [ClaudeGatewayService, AiCoachService],
})
export class AiCoachModule {}
