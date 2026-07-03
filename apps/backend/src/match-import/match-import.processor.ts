import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { MATCH_IMPORT_QUEUE } from '../queue/queue.constants';
import { RiotPlatformRegion } from '../riot/riot-region';
import { MatchImportService } from './match-import.service';

@Processor(MATCH_IMPORT_QUEUE)
export class MatchImportProcessor extends WorkerHost {
  constructor(private readonly matchImportService: MatchImportService) {
    super();
  }

  async process(job: Job<{ matchId: string; region: RiotPlatformRegion }>): Promise<void> {
    await this.matchImportService.importMatch(job.data.matchId, job.data.region);
  }
}
