import { Module } from '@nestjs/common';
import { MatchParticipantsModule } from '../match-participants/match-participants.module';
import { HistoricalComparisonService } from './historical-comparison.service';

@Module({
  imports: [MatchParticipantsModule],
  providers: [HistoricalComparisonService],
  exports: [HistoricalComparisonService],
})
export class StatisticsModule {}
