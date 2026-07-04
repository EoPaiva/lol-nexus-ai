import { Module } from '@nestjs/common';
import { MatchesModule } from '../matches/matches.module';
import { MatchParticipantsModule } from '../match-participants/match-participants.module';
import { StatisticsModule } from '../statistics/statistics.module';
import { PostGameReportService } from './post-game-report.service';

@Module({
  imports: [MatchesModule, MatchParticipantsModule, StatisticsModule],
  providers: [PostGameReportService],
  exports: [PostGameReportService],
})
export class PostGameReportModule {}
