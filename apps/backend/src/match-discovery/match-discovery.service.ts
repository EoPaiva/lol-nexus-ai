import { Injectable } from '@nestjs/common';
import { RiotGatewayService } from '../riot/riot-gateway.service';
import { MatchRepository } from '../matches/match.repository';
import { RiotPlatformRegion } from '../riot/riot-region';

@Injectable()
export class MatchDiscoveryService {
  constructor(
    private readonly gateway: RiotGatewayService,
    private readonly matchRepository: MatchRepository,
  ) {}

  async discoverNewMatchIds(puuid: string, region: RiotPlatformRegion): Promise<string[]> {
    const matchIds = await this.gateway.getMatchIdsByPuuid(puuid, region);

    const existenceChecks = await Promise.all(
      matchIds.map((matchId) => this.matchRepository.exists(matchId)),
    );

    return matchIds.filter((_, index) => !existenceChecks[index]);
  }
}
