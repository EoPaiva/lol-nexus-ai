import { Module } from '@nestjs/common';
import { RankedEntryRepository } from './ranked-entry.repository';

@Module({
  providers: [RankedEntryRepository],
  exports: [RankedEntryRepository],
})
export class RankedEntriesModule {}
