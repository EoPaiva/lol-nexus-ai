import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.constants';
import { RIOT_RATE_LIMIT_SLEEP, RiotSleep } from './riot.constants';

interface RateWindow {
  key: string;
  windowSeconds: number;
  limit: number;
}

const WINDOWS: RateWindow[] = [
  { key: 'riot:ratelimit:app:1s', windowSeconds: 1, limit: 20 },
  { key: 'riot:ratelimit:app:120s', windowSeconds: 120, limit: 100 },
];

@Injectable()
export class RiotRateLimiterService {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(RIOT_RATE_LIMIT_SLEEP) private readonly sleep: RiotSleep,
  ) {}

  async acquire(): Promise<void> {
    for (const window of WINDOWS) {
      await this.waitForWindow(window);
    }
  }

  private async waitForWindow(window: RateWindow): Promise<void> {
    for (;;) {
      const count = await this.redis.incr(window.key);
      if (count === 1) {
        await this.redis.expire(window.key, window.windowSeconds);
      }
      if (count <= window.limit) {
        return;
      }
      const ttlMs = await this.redis.pttl(window.key);
      await this.sleep(ttlMs > 0 ? ttlMs : window.windowSeconds * 1000);
    }
  }
}
