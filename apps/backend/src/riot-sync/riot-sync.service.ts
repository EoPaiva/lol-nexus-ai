import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { RiotGatewayService } from '../riot/riot-gateway.service';
import { RiotAccountRepository } from '../riot-accounts/riot-account.repository';
import { MatchDiscoveryService } from '../match-discovery/match-discovery.service';
import { RankedEntryRepository } from '../ranked-entries/ranked-entry.repository';
import { LoggerService } from '../logger/logger.service';
import { MATCH_IMPORT_QUEUE } from '../queue/queue.constants';

@Injectable()
export class RiotSyncService {
  constructor(
    private readonly gateway: RiotGatewayService,
    private readonly riotAccountRepository: RiotAccountRepository,
    private readonly matchDiscovery: MatchDiscoveryService,
    private readonly rankedEntryRepository: RankedEntryRepository,
    @InjectQueue(MATCH_IMPORT_QUEUE) private readonly matchImportQueue: Queue,
    private readonly logger: LoggerService,
  ) {}

  async syncAccount(riotAccountId: string): Promise<void> {
    const account = await this.riotAccountRepository.findActiveById(riotAccountId);

    if (!account) {
      this.logger.warn(
        `Riot account not found; skipping sync (may have been soft-deleted)`,
        'RiotSyncService',
        { riotAccountId },
      );
      return;
    }

    const newMatchIds = await this.matchDiscovery.discoverNewMatchIds(account.puuid, account.region);

    for (const matchId of newMatchIds) {
      await this.matchImportQueue.add(
        'import',
        { matchId, region: account.region },
        { jobId: matchId },
      );
    }

    const entries = await this.gateway.getLeagueEntriesByPuuid(account.puuid, account.region);
    await this.rankedEntryRepository.upsertMany(account.id, entries);
  }
}
