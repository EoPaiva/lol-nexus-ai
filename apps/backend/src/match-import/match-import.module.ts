import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { MATCH_IMPORT_QUEUE } from '../queue/queue.constants';
import { MatchesModule } from '../matches/matches.module';
import { RiotAccountsModule } from '../riot-accounts/riot-accounts.module';
import { LoggerModule } from '../logger/logger.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { MatchTimelineModule } from '../match-timeline/match-timeline.module';
import { MatchImportService } from './match-import.service';
import { MatchImportProcessor } from './match-import.processor';

@Module({
  imports: [
    BullModule.registerQueue({ name: MATCH_IMPORT_QUEUE }),
    MatchesModule,
    RiotAccountsModule,
    LoggerModule,
    NotificationsModule,
    MatchTimelineModule,
  ],
  providers: [MatchImportService, MatchImportProcessor],
  exports: [MatchImportService],
})
export class MatchImportModule {}
