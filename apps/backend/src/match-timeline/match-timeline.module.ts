import { Module } from '@nestjs/common';
import { MatchTimelineRepository } from './match-timeline.repository';

@Module({
  providers: [MatchTimelineRepository],
  exports: [MatchTimelineRepository],
})
export class MatchTimelineModule {}
