import { Module } from '@nestjs/common';
import { MatchRepository } from './match.repository';

@Module({
  providers: [MatchRepository],
  exports: [MatchRepository],
})
export class MatchesModule {}
