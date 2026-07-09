import { Module } from '@nestjs/common';
import { CoachAdviceRepository } from './coach-advice.repository';

@Module({
  providers: [CoachAdviceRepository],
  exports: [CoachAdviceRepository],
})
export class CoachAdviceModule {}
