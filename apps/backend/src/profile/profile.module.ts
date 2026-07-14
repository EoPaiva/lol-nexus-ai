import { Module } from '@nestjs/common';
import { MatchParticipantsModule } from '../match-participants/match-participants.module';
import { ProfileService } from './profile.service';

@Module({
  imports: [MatchParticipantsModule],
  providers: [ProfileService],
  exports: [ProfileService],
})
export class ProfileModule {}
