import { Region, RiotAccount } from '@prisma/client';
import { RiotMatchDto } from '../riot/riot-gateway.dto';
import { RiotGatewayService } from '../riot/riot-gateway.service';
import { RiotAccountRepository } from '../riot-accounts/riot-account.repository';
import { MatchRepository } from '../matches/match.repository';
import { LoggerService } from '../logger/logger.service';
import { NotificationService } from '../notifications/notification.service';
import { MatchTimelineRepository } from '../match-timeline/match-timeline.repository';
import { MatchImportService } from './match-import.service';

describe('MatchImportService', () => {
  const makeMockGateway = (
    overrides: Partial<Record<'getMatchById' | 'getMatchTimeline', jest.Mock>>,
  ): RiotGatewayService =>
    ({
      getMatchById: jest.fn(),
      getMatchTimeline: jest.fn(),
      ...overrides,
    }) as unknown as RiotGatewayService;

  const makeMockMatchRepo = (
    overrides: Partial<Record<'exists' | 'upsertWithParticipants', jest.Mock>>,
  ): MatchRepository =>
    ({
      exists: jest.fn(),
      upsertWithParticipants: jest.fn(),
      ...overrides,
    }) as unknown as MatchRepository;

  const makeMockRiotAccountRepo = (
    overrides: Partial<Record<'findActiveByPuuid', jest.Mock>> = {},
  ): RiotAccountRepository =>
    ({
      findActiveByPuuid: jest.fn(),
      ...overrides,
    }) as unknown as RiotAccountRepository;

  const makeMockLogger = (): LoggerService =>
    ({
      info: jest.fn(),
      debug: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    }) as unknown as LoggerService;

  const makeMockNotificationService = (
    overrides: Partial<Record<'notifyNewMatch', jest.Mock>> = {},
  ): NotificationService =>
    ({
      notifyNewMatch: jest.fn(),
      ...overrides,
    }) as unknown as NotificationService;

  const makeMockMatchTimelineRepository = (
    overrides: Partial<Record<'upsert', jest.Mock>> = {},
  ): MatchTimelineRepository =>
    ({
      upsert: jest.fn(),
      ...overrides,
    }) as unknown as MatchTimelineRepository;

  const createMockRiotMatchDto = (): RiotMatchDto => ({
    metadata: {
      matchId: 'match-123',
      participants: ['puuid-1', 'puuid-2'],
    },
    info: {
      queueId: 420,
      gameCreation: 1719072000000,
      gameDuration: 1825,
      gameVersion: '14.12.1.9999',
      participants: [
        {
          puuid: 'puuid-1',
          championId: 1,
          championName: 'Annie',
          teamId: 100,
          individualPosition: 'MIDDLE',
          win: true,
          kills: 10,
          deaths: 2,
          assists: 15,
          totalMinionsKilled: 250,
          neutralMinionsKilled: 5,
          goldEarned: 12500,
          visionScore: 42,
          totalDamageDealtToChampions: 18000,
        },
        {
          puuid: 'puuid-2',
          championId: 2,
          championName: 'Olaf',
          teamId: 100,
          individualPosition: 'TOP',
          win: true,
          kills: 5,
          deaths: 3,
          assists: 8,
          totalMinionsKilled: 180,
          neutralMinionsKilled: 8,
          goldEarned: 11000,
          visionScore: 25,
          totalDamageDealtToChampions: 15000,
        },
      ],
    },
  });

  it('returns early if match already exists, logging info', async () => {
    const exists = jest.fn().mockResolvedValue(true);
    const getMatchById = jest.fn();
    const logger = makeMockLogger();
    const notifyNewMatch = jest.fn();

    const service = new MatchImportService(
      makeMockGateway({ getMatchById }),
      makeMockMatchRepo({ exists }),
      makeMockRiotAccountRepo(),
      logger,
      makeMockNotificationService({ notifyNewMatch }),
      makeMockMatchTimelineRepository(),
    );

    await service.importMatch('match-123', Region.BR1);

    expect(exists).toHaveBeenCalledWith('match-123');
    expect(getMatchById).not.toHaveBeenCalled();
    expect(notifyNewMatch).not.toHaveBeenCalled();
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(logger.info).toHaveBeenCalledWith(
      expect.stringContaining('already exists'),
      'MatchImportService',
      { matchId: 'match-123' },
    );
  });

  it('fetches match via gateway if not exists', async () => {
    const dto = createMockRiotMatchDto();
    const exists = jest.fn().mockResolvedValue(false);
    const getMatchById = jest.fn().mockResolvedValue(dto);
    const upsertWithParticipants = jest.fn().mockResolvedValue(undefined);
    const findActiveByPuuid = jest.fn().mockResolvedValue(null);
    const notifyNewMatch = jest.fn().mockResolvedValue(undefined);

    const service = new MatchImportService(
      makeMockGateway({ getMatchById }),
      makeMockMatchRepo({ exists, upsertWithParticipants }),
      makeMockRiotAccountRepo({ findActiveByPuuid }),
      makeMockLogger(),
      makeMockNotificationService({ notifyNewMatch }),
      makeMockMatchTimelineRepository(),
    );

    await service.importMatch('match-123', Region.BR1);

    expect(getMatchById).toHaveBeenCalledWith('match-123', Region.BR1);
  });

  it('resolves riotAccountId for each participant via findActiveByPuuid', async () => {
    const dto = createMockRiotMatchDto();
    const mockAccount: RiotAccount = {
      id: 'ra-1',
      userId: 'u1',
      puuid: 'puuid-1',
      gameName: 'Player',
      tagLine: 'NA1',
      region: Region.BR1,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    const exists = jest.fn().mockResolvedValue(false);
    const getMatchById = jest.fn().mockResolvedValue(dto);
    const upsertWithParticipants = jest.fn().mockResolvedValue(undefined);
    const findActiveByPuuid = jest.fn().mockImplementation((puuid: string) => {
      if (puuid === 'puuid-1') return Promise.resolve(mockAccount);
      return Promise.resolve(null);
    });
    const notifyNewMatch = jest.fn().mockResolvedValue(undefined);

    const service = new MatchImportService(
      makeMockGateway({ getMatchById }),
      makeMockMatchRepo({ exists, upsertWithParticipants }),
      makeMockRiotAccountRepo({ findActiveByPuuid }),
      makeMockLogger(),
      makeMockNotificationService({ notifyNewMatch }),
      makeMockMatchTimelineRepository(),
    );

    await service.importMatch('match-123', Region.BR1);

    expect(findActiveByPuuid).toHaveBeenCalledWith('puuid-1');
    expect(findActiveByPuuid).toHaveBeenCalledWith('puuid-2');
  });

  it('persists match + participants via upsertWithParticipants', async () => {
    const dto = createMockRiotMatchDto();
    const mockAccount: RiotAccount = {
      id: 'ra-1',
      userId: 'u1',
      puuid: 'puuid-1',
      gameName: 'Player',
      tagLine: 'NA1',
      region: Region.BR1,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };

    const exists = jest.fn().mockResolvedValue(false);
    const getMatchById = jest.fn().mockResolvedValue(dto);
    const upsertWithParticipants = jest.fn().mockResolvedValue(undefined);
    const findActiveByPuuid = jest.fn().mockImplementation((puuid: string) => {
      if (puuid === 'puuid-1') return Promise.resolve(mockAccount);
      return Promise.resolve(null);
    });
    const notifyNewMatch = jest.fn().mockResolvedValue(undefined);

    const service = new MatchImportService(
      makeMockGateway({ getMatchById }),
      makeMockMatchRepo({ exists, upsertWithParticipants }),
      makeMockRiotAccountRepo({ findActiveByPuuid }),
      makeMockLogger(),
      makeMockNotificationService({ notifyNewMatch }),
      makeMockMatchTimelineRepository(),
    );

    await service.importMatch('match-123', Region.BR1);

    expect(upsertWithParticipants).toHaveBeenCalled();
    const callArgs = upsertWithParticipants.mock.calls[0];
    expect(callArgs[0].id).toBe('match-123');
    expect(callArgs[0].queueId).toBe(420);
    expect(callArgs[1]).toHaveLength(2);
    expect(callArgs[1][0].riotAccountId).toBe('ra-1');
    expect(callArgs[1][0].puuid).toBe('puuid-1');
    expect(callArgs[1][1].riotAccountId).toBeNull();
  });

  it('handles participants with null riotAccountId (no linked account)', async () => {
    const dto = createMockRiotMatchDto();
    const exists = jest.fn().mockResolvedValue(false);
    const getMatchById = jest.fn().mockResolvedValue(dto);
    const upsertWithParticipants = jest.fn().mockResolvedValue(undefined);
    const findActiveByPuuid = jest.fn().mockResolvedValue(null); // no accounts linked
    const notifyNewMatch = jest.fn().mockResolvedValue(undefined);

    const service = new MatchImportService(
      makeMockGateway({ getMatchById }),
      makeMockMatchRepo({ exists, upsertWithParticipants }),
      makeMockRiotAccountRepo({ findActiveByPuuid }),
      makeMockLogger(),
      makeMockNotificationService({ notifyNewMatch }),
      makeMockMatchTimelineRepository(),
    );

    await service.importMatch('match-123', Region.BR1);

    expect(upsertWithParticipants).toHaveBeenCalled();
    const callArgs = upsertWithParticipants.mock.calls[0];
    expect(callArgs[1][0].riotAccountId).toBeNull();
    expect(callArgs[1][1].riotAccountId).toBeNull();
  });

  it('calls notifyNewMatch with matchId after successful import', async () => {
    const dto = createMockRiotMatchDto();
    const exists = jest.fn().mockResolvedValue(false);
    const getMatchById = jest.fn().mockResolvedValue(dto);
    const upsertWithParticipants = jest.fn().mockResolvedValue(undefined);
    const findActiveByPuuid = jest.fn().mockResolvedValue(null);
    const notifyNewMatch = jest.fn().mockResolvedValue(undefined);
    const logger = makeMockLogger();

    const service = new MatchImportService(
      makeMockGateway({ getMatchById }),
      makeMockMatchRepo({ exists, upsertWithParticipants }),
      makeMockRiotAccountRepo({ findActiveByPuuid }),
      logger,
      makeMockNotificationService({ notifyNewMatch }),
      makeMockMatchTimelineRepository(),
    );

    await service.importMatch('match-123', Region.BR1);

    expect(notifyNewMatch).toHaveBeenCalledWith('match-123');
    // Verify it was called (the order is ensured by the sequential await in importMatch)
    expect(upsertWithParticipants).toHaveBeenCalled();
  });

  it('does not throw if notifyNewMatch rejects', async () => {
    const dto = createMockRiotMatchDto();
    const exists = jest.fn().mockResolvedValue(false);
    const getMatchById = jest.fn().mockResolvedValue(dto);
    const upsertWithParticipants = jest.fn().mockResolvedValue(undefined);
    const findActiveByPuuid = jest.fn().mockResolvedValue(null);
    const notifyNewMatch = jest.fn().mockRejectedValue(new Error('Notification failed'));
    const logger = makeMockLogger();

    const service = new MatchImportService(
      makeMockGateway({ getMatchById }),
      makeMockMatchRepo({ exists, upsertWithParticipants }),
      makeMockRiotAccountRepo({ findActiveByPuuid }),
      logger,
      makeMockNotificationService({ notifyNewMatch }),
      makeMockMatchTimelineRepository(),
    );

    // Should not throw, should resolve normally
    await expect(service.importMatch('match-123', Region.BR1)).resolves.toBeUndefined();

    // But should have logged a warning
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(logger.warn).toHaveBeenCalled();
  });

  it('fetches and persists timeline with correct matchId after successful match import', async () => {
    const dto = createMockRiotMatchDto();
    const timelineDto = {
      metadata: { matchId: 'match-123', participants: ['puuid-1', 'puuid-2'] },
      info: { frameInterval: 60000, frames: [] },
    };

    const exists = jest.fn().mockResolvedValue(false);
    const getMatchById = jest.fn().mockResolvedValue(dto);
    const upsertWithParticipants = jest.fn().mockResolvedValue(undefined);
    const findActiveByPuuid = jest.fn().mockResolvedValue(null);
    const notifyNewMatch = jest.fn().mockResolvedValue(undefined);
    const getMatchTimeline = jest.fn().mockResolvedValue(timelineDto);
    const timelineUpsert = jest.fn().mockResolvedValue(undefined);

    const service = new MatchImportService(
      makeMockGateway({ getMatchById, getMatchTimeline }),
      makeMockMatchRepo({ exists, upsertWithParticipants }),
      makeMockRiotAccountRepo({ findActiveByPuuid }),
      makeMockLogger(),
      makeMockNotificationService({ notifyNewMatch }),
      makeMockMatchTimelineRepository({ upsert: timelineUpsert }),
    );

    await service.importMatch('match-123', Region.BR1);

    expect(getMatchTimeline).toHaveBeenCalledWith('match-123', Region.BR1);
    expect(timelineUpsert).toHaveBeenCalledWith('match-123', timelineDto);
  });

  it('does not throw if getMatchTimeline rejects and still calls notifyNewMatch', async () => {
    const dto = createMockRiotMatchDto();
    const exists = jest.fn().mockResolvedValue(false);
    const getMatchById = jest.fn().mockResolvedValue(dto);
    const upsertWithParticipants = jest.fn().mockResolvedValue(undefined);
    const findActiveByPuuid = jest.fn().mockResolvedValue(null);
    const notifyNewMatch = jest.fn().mockResolvedValue(undefined);
    const getMatchTimeline = jest.fn().mockRejectedValue(new Error('Timeline fetch failed'));
    const timelineUpsert = jest.fn().mockResolvedValue(undefined);
    const logger = makeMockLogger();

    const service = new MatchImportService(
      makeMockGateway({ getMatchById, getMatchTimeline }),
      makeMockMatchRepo({ exists, upsertWithParticipants }),
      makeMockRiotAccountRepo({ findActiveByPuuid }),
      logger,
      makeMockNotificationService({ notifyNewMatch }),
      makeMockMatchTimelineRepository({ upsert: timelineUpsert }),
    );

    // Should not throw, should resolve normally
    await expect(service.importMatch('match-123', Region.BR1)).resolves.toBeUndefined();

    // Timeline failure should be logged as warning
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('Falha ao buscar/persistir timeline'),
      'MatchImportService',
      expect.objectContaining({ matchId: 'match-123' }),
    );

    // But notifyNewMatch should still be called (not blocked by timeline failure)
    expect(notifyNewMatch).toHaveBeenCalledWith('match-123');
  });
});
