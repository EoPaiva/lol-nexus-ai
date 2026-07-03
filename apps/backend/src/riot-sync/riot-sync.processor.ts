import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { RIOT_SYNC_QUEUE } from '../queue/queue.constants';
import { RiotSyncService } from './riot-sync.service';

@Processor(RIOT_SYNC_QUEUE)
export class RiotSyncProcessor extends WorkerHost {
  constructor(private readonly riotSyncService: RiotSyncService) {
    super();
  }

  async process(job: Job<{ riotAccountId: string }>): Promise<void> {
    await this.riotSyncService.syncAccount(job.data.riotAccountId);
  }
}
