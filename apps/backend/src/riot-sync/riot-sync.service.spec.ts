import { Region, RiotAccount } from '@prisma/client';
import { Queue } from 'bullmq';
import { RiotGatewayService } from '../riot/riot-gateway.service';
import { RiotAccountRepository } from '../riot-accounts/riot-account.repository';
import { MatchDiscoveryService } from '../match-discovery/match-discovery.service';
import { RankedEntryRepository } from '../ranked-entries/ranked-entry.repository';
import { LoggerService } from '../logger/logger.service';
import { RiotSyncService } from './riot-sync.service';

describe('RiotSyncService', () => {
  const makeMockGateway = (
    overrides: Partial<Record<'getLeagueEntriesByPuuid', jest.Mock>>,
  ): RiotGatewayService =>
    ({
      getLeagueEntriesByPuuid: jest.fn(),
      ...overrides,
    }) as unknown as RiotGatewayService;

  const makeMockRiotAccountRepo = (
    overrides: Partial<Record<'findActiveById', jest.Mock>>,
  ): RiotAccountRepository =>
    ({
      findActiveById: jest.fn(),
      ...overrides,
    }) as unknown as RiotAccountRepository;

  const makeMockMatchDiscovery = (
    overrides: Partial<Record<'discoverNewMatchIds', jest.Mock>>,
  ): MatchDiscoveryService =>
    ({
      discoverNewMatchIds: jest.fn(),
      ...overrides,
    }) as unknown as MatchDiscoveryService;

  const makeMockRankedEntryRepo = (
    overrides: Partial<Record<'upsertMany', jest.Mock>>,
  ): RankedEntryRepository =>
    ({
      upsertMany: jest.fn(),
      ...overrides,
    }) as unknown as RankedEntryRepository;

  const makeMockQueue = (
    overrides: Partial<Record<'add', jest.Mock>>,
  ): Queue =>
    ({
      add: jest.fn(),
      ...overrides,
    }) as unknown as Queue;

  const makeMockLogger = (): LoggerService =>
    ({
      info: jest.fn(),
      debug: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    }) as unknown as LoggerService;

  const createMockRiotAccount = (): RiotAccount => ({
    id: 'ra-1',
    userId: 'u-1',
    puuid: 'puuid-1',
    gameName: 'Player',
    tagLine: 'NA1',
    region: Region.BR1,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  });

  it('no new match ids → no queue.add calls, ranked still upserted', async () => {
    const mockAccount = createMockRiotAccount();
    const findActiveById = jest.fn().mockResolvedValue(mockAccount);
    const discoverNewMatchIds = jest.fn().mockResolvedValue([]); // no new matches
    const add = jest.fn();
    const upsertMany = jest.fn().mockResolvedValue(undefined);
    const getLeagueEntriesByPuuid = jest.fn().mockResolvedValue([
      { queueType: 'RANKED_SOLO_5x5', tier: 'GOLD', rank: 'I', leaguePoints: 50, wins: 20, losses: 10 },
    ]);

    const service = new RiotSyncService(
      makeMockGateway({ getLeagueEntriesByPuuid }),
      makeMockRiotAccountRepo({ findActiveById }),
      makeMockMatchDiscovery({ discoverNewMatchIds }),
      makeMockRankedEntryRepo({ upsertMany }),
      makeMockQueue({ add }),
      makeMockLogger(),
    );

    await service.syncAccount('ra-1');

    expect(findActiveById).toHaveBeenCalledWith('ra-1');
    expect(discoverNewMatchIds).toHaveBeenCalledWith('puuid-1', Region.BR1);
    expect(add).not.toHaveBeenCalled();
    expect(upsertMany).toHaveBeenCalledWith('ra-1', [
      { queueType: 'RANKED_SOLO_5x5', tier: 'GOLD', rank: 'I', leaguePoints: 50, wins: 20, losses: 10 },
    ]);
  });

  it('new match ids → queue.add called once per id with jobId: matchId', async () => {
    const mockAccount = createMockRiotAccount();
    const findActiveById = jest.fn().mockResolvedValue(mockAccount);
    const discoverNewMatchIds = jest.fn().mockResolvedValue(['match-1', 'match-2']);
    const add = jest.fn().mockResolvedValue(undefined);
    const upsertMany = jest.fn().mockResolvedValue(undefined);
    const getLeagueEntriesByPuuid = jest.fn().mockResolvedValue([]);

    const service = new RiotSyncService(
      makeMockGateway({ getLeagueEntriesByPuuid }),
      makeMockRiotAccountRepo({ findActiveById }),
      makeMockMatchDiscovery({ discoverNewMatchIds }),
      makeMockRankedEntryRepo({ upsertMany }),
      makeMockQueue({ add }),
      makeMockLogger(),
    );

    await service.syncAccount('ra-1');

    expect(add).toHaveBeenCalledTimes(2);
    expect(add).toHaveBeenCalledWith('import', { matchId: 'match-1', region: Region.BR1 }, { jobId: 'match-1' });
    expect(add).toHaveBeenCalledWith('import', { matchId: 'match-2', region: Region.BR1 }, { jobId: 'match-2' });
  });

  it('account not found → no-op, no calls to gateway/queue, logs warning', async () => {
    const findActiveById = jest.fn().mockResolvedValue(null);
    const discoverNewMatchIds = jest.fn();
    const add = jest.fn();
    const upsertMany = jest.fn();
    const getLeagueEntriesByPuuid = jest.fn();
    const logger = makeMockLogger();

    const service = new RiotSyncService(
      makeMockGateway({ getLeagueEntriesByPuuid }),
      makeMockRiotAccountRepo({ findActiveById }),
      makeMockMatchDiscovery({ discoverNewMatchIds }),
      makeMockRankedEntryRepo({ upsertMany }),
      makeMockQueue({ add }),
      logger,
    );

    await service.syncAccount('nonexistent-id');

    expect(findActiveById).toHaveBeenCalledWith('nonexistent-id');
    expect(discoverNewMatchIds).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
    expect(upsertMany).not.toHaveBeenCalled();
    expect(getLeagueEntriesByPuuid).not.toHaveBeenCalled();
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('not found'),
      'RiotSyncService',
      { riotAccountId: 'nonexistent-id' },
    );
  });

  it('ranked entries correctly passed through to upsertMany', async () => {
    const mockAccount = createMockRiotAccount();
    const findActiveById = jest.fn().mockResolvedValue(mockAccount);
    const discoverNewMatchIds = jest.fn().mockResolvedValue([]);
    const add = jest.fn();
    const upsertMany = jest.fn().mockResolvedValue(undefined);
    const entries = [
      { queueType: 'RANKED_SOLO_5x5', tier: 'GOLD', rank: 'I', leaguePoints: 50, wins: 20, losses: 10 },
      { queueType: 'RANKED_FLEX_SR', tier: 'SILVER', rank: 'II', leaguePoints: 75, wins: 15, losses: 20 },
    ];
    const getLeagueEntriesByPuuid = jest.fn().mockResolvedValue(entries);

    const service = new RiotSyncService(
      makeMockGateway({ getLeagueEntriesByPuuid }),
      makeMockRiotAccountRepo({ findActiveById }),
      makeMockMatchDiscovery({ discoverNewMatchIds }),
      makeMockRankedEntryRepo({ upsertMany }),
      makeMockQueue({ add }),
      makeMockLogger(),
    );

    await service.syncAccount('ra-1');

    expect(getLeagueEntriesByPuuid).toHaveBeenCalledWith('puuid-1', Region.BR1);
    expect(upsertMany).toHaveBeenCalledWith('ra-1', entries);
  });
});
