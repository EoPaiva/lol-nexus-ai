import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { MatchDiscoveryModule } from '../match-discovery/match-discovery.module';
import { RiotAccountsModule } from '../riot-accounts/riot-accounts.module';
import { RankedEntriesModule } from '../ranked-entries/ranked-entries.module';
import { RIOT_SYNC_QUEUE } from '../queue/queue.constants';
import { RiotSyncService } from './riot-sync.service';
import { RiotSyncProcessor } from './riot-sync.processor';

@Module({
  imports: [
    BullModule.registerQueue({ name: RIOT_SYNC_QUEUE }),
    MatchDiscoveryModule,
    RiotAccountsModule,
    RankedEntriesModule,
  ],
  providers: [RiotSyncService, RiotSyncProcessor],
})
export class RiotSyncModule {}
