import { Injectable } from '@nestjs/common';
import { RiotPlatformRegion } from '../riot/riot-region';
import { RiotGatewayService } from '../riot/riot-gateway.service';
import { MatchRepository } from '../matches/match.repository';
import { RiotAccountRepository } from '../riot-accounts/riot-account.repository';
import { LoggerService } from '../logger/logger.service';
import { NotificationService } from '../notifications/notification.service';
import { MatchTimelineRepository } from '../match-timeline/match-timeline.repository';
import { mapRiotMatch } from './match-import.mapper';

@Injectable()
export class MatchImportService {
  constructor(
    private readonly gateway: RiotGatewayService,
    private readonly matchRepository: MatchRepository,
    private readonly riotAccountRepository: RiotAccountRepository,
    private readonly logger: LoggerService,
    private readonly notifications: NotificationService,
    private readonly matchTimeline: MatchTimelineRepository,
  ) {}

  async importMatch(matchId: string, region: RiotPlatformRegion): Promise<void> {
    // Check idempotency: if match already exists, return early
    const exists = await this.matchRepository.exists(matchId);
    if (exists) {
      this.logger.info('Match already exists, skipping import', 'MatchImportService', { matchId });
      return;
    }

    // Fetch match data from Riot API via gateway
    const dto = await this.gateway.getMatchById(matchId, region);

    // Resolve riotAccountId for each participant
    const resolveRiotAccountId = async (puuid: string): Promise<string | null> => {
      const account = await this.riotAccountRepository.findActiveByPuuid(puuid);
      return account?.id ?? null;
    };

    // Resolve all participants in parallel to avoid sequential lookups
    const participantPuuids = (dto.info.participants as Array<Record<string, unknown>>).map(
      (p) => p.puuid as string,
    );

    const riotAccountIds = await Promise.all(
      participantPuuids.map((puuid) => resolveRiotAccountId(puuid)),
    );

    const puuidToRiotAccountId: Record<string, string | null> = {};
    participantPuuids.forEach((puuid, idx) => {
      puuidToRiotAccountId[puuid] = riotAccountIds[idx];
    });

    // Map Riot match DTO to repository shape
    const { match, participants } = mapRiotMatch(dto, (puuid) => puuidToRiotAccountId[puuid]);

    // Persist via repository
    await this.matchRepository.upsertWithParticipants(match, participants);

    this.logger.info('Match imported successfully', 'MatchImportService', {
      matchId,
      participantCount: participants.length,
    });

    // Fetch and persist timeline (wrapped in separate try/catch so timeline failures
    // never cause the import job to be marked as failed by BullMQ and retried)
    try {
      const timeline = await this.gateway.getMatchTimeline(matchId, region);
      await this.matchTimeline.upsert(matchId, timeline);
    } catch (error) {
      this.logger.warn('Falha ao buscar/persistir timeline da partida', 'MatchImportService', {
        matchId,
        error: error instanceof Error ? error.message : String(error),
      });
    }

    // Notify about new match (wrapped in separate try/catch so notification failures
    // never cause the import job to be marked as failed by BullMQ and retried)
    try {
      await this.notifications.notifyNewMatch(matchId);
    } catch (error) {
      this.logger.warn('Falha ao notificar sobre nova partida', 'MatchImportService', {
        matchId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
