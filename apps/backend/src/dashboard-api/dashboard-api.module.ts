import { Module } from '@nestjs/common';
import { CoachAdviceModule } from '../coach-advice/coach-advice.module';
import { MatchParticipantsModule } from '../match-participants/match-participants.module';
import { MatchesModule } from '../matches/matches.module';
import { MatchTimelineModule } from '../match-timeline/match-timeline.module';
import { PostGameReportModule } from '../post-game-report/post-game-report.module';
import { RankedEntriesModule } from '../ranked-entries/ranked-entries.module';
import { RiotAccountsModule } from '../riot-accounts/riot-accounts.module';
import { DashboardApiController } from './dashboard-api.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [
    RiotAccountsModule,
    MatchParticipantsModule,
    MatchesModule,
    MatchTimelineModule,
    RankedEntriesModule,
    PostGameReportModule,
    CoachAdviceModule,
  ],
  providers: [DashboardService],
  controllers: [DashboardApiController],
})
export class DashboardApiModule {}
