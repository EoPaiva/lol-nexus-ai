import { Module } from '@nestjs/common';
import { GuildConfigRepository } from './guild-config.repository';

@Module({
  providers: [GuildConfigRepository],
  exports: [GuildConfigRepository],
})
export class GuildConfigModule {}
