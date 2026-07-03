import { Global, Module } from '@nestjs/common';
import { RedisClientService } from './redis-client.service';
import { REDIS_CLIENT } from './redis.constants';

@Global()
@Module({
  providers: [RedisClientService, { provide: REDIS_CLIENT, useExisting: RedisClientService }],
  exports: [REDIS_CLIENT],
})
export class RedisModule {}
