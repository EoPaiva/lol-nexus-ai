import { Module } from '@nestjs/common';
import { GeminiGatewayService } from './gemini-gateway.service';
import { AiCoachService } from './ai-coach.service';
import { CoachAdviceModule } from '../coach-advice/coach-advice.module';
import { PostGameReportModule } from '../post-game-report/post-game-report.module';
import { MatchesModule } from '../matches/matches.module';

@Module({
  imports: [CoachAdviceModule, PostGameReportModule, MatchesModule],
  providers: [GeminiGatewayService, AiCoachService],
  exports: [GeminiGatewayService, AiCoachService],
})
export class AiCoachModule {}
