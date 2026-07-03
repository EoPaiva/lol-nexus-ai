import { Module } from '@nestjs/common';
import { MatchesModule } from '../matches/matches.module';
import { MatchDiscoveryService } from './match-discovery.service';

@Module({
  imports: [MatchesModule],
  providers: [MatchDiscoveryService],
  exports: [MatchDiscoveryService],
})
export class MatchDiscoveryModule {}
