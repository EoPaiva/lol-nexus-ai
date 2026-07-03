import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { AppConfigService } from '../config/app-config.service';

@Injectable()
export class RedisClientService extends Redis implements OnModuleDestroy {
  constructor(config: AppConfigService) {
    super(config.redisUrl);
  }

  async onModuleDestroy(): Promise<void> {
    await this.quit();
  }
}
