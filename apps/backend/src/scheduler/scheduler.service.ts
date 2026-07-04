import { Inject, Injectable } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { RiotAccountRepository } from '../riot-accounts/riot-account.repository';
import { REDIS_CLIENT } from '../redis/redis.constants';
import { RIOT_SYNC_QUEUE } from '../queue/queue.constants';
import { LoggerService } from '../logger/logger.service';

const SCHEDULER_INTERVAL_MS = 5 * 60_000; // 5 minutes
const SYNC_COOLDOWN_SECONDS = 240; // 4 minutes

@Injectable()
export class SchedulerService {
  constructor(
    private readonly riotAccounts: RiotAccountRepository,
    @InjectQueue(RIOT_SYNC_QUEUE) private readonly riotSyncQueue: Queue,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly logger: LoggerService,
  ) {}

  @Interval(SCHEDULER_INTERVAL_MS)
  async tick(): Promise<void> {
    this.logger.debug('SchedulerService tick started', 'SchedulerService');
    const accounts = await this.riotAccounts.findAllActive();
    for (const account of accounts) {
      const cooldownKey = `riot-sync:cooldown:${account.id}`;
      const acquired = await this.redis.set(cooldownKey, '1', 'EX', SYNC_COOLDOWN_SECONDS, 'NX');
      if (acquired === null) continue;
      await this.riotSyncQueue.add('sync', { riotAccountId: account.id }, { jobId: account.id });
    }
  }
}
