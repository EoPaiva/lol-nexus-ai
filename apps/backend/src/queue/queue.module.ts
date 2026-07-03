import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AppConfigService } from '../config/app-config.service';
import { MATCH_IMPORT_QUEUE, RIOT_SYNC_QUEUE } from './queue.constants';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        connection: { url: config.redisUrl, maxRetriesPerRequest: null },
      }),
    }),
    BullModule.registerQueue({ name: RIOT_SYNC_QUEUE }, { name: MATCH_IMPORT_QUEUE }),
  ],
  exports: [BullModule],
})
export class QueueModule {}
