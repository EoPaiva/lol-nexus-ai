import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { RiotAccountsModule } from '../riot-accounts/riot-accounts.module';
import { RIOT_SYNC_QUEUE } from '../queue/queue.constants';
import { SchedulerService } from './scheduler.service';

@Module({
  imports: [BullModule.registerQueue({ name: RIOT_SYNC_QUEUE }), RiotAccountsModule],
  providers: [SchedulerService],
})
export class SchedulerModule {}
