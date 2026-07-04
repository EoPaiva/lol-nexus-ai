import { Module } from '@nestjs/common';
import { MatchParticipantRepository } from './match-participant.repository';

@Module({
  providers: [MatchParticipantRepository],
  exports: [MatchParticipantRepository],
})
export class MatchParticipantsModule {}
