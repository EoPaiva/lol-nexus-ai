import { Injectable } from '@nestjs/common';
import { HealthCheckError, HealthIndicator, HealthIndicatorResult } from '@nestjs/terminus';
import Redis from 'ioredis';
import { AppConfigService } from '../config/app-config.service';

@Injectable()
export class RedisHealthIndicator extends HealthIndicator {
  constructor(private readonly config: AppConfigService) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    const client = new Redis(this.config.redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
    });
    try {
      await client.connect();
      const pong = await client.ping();
      if (pong !== 'PONG') {
        const pongStr = String(pong);
        throw new Error(`resposta inesperada: ${pongStr}`);
      }
      return this.getStatus(key, true);
    } catch {
      throw new HealthCheckError('Redis indisponível', this.getStatus(key, false));
    } finally {
      client.disconnect();
    }
  }
}
