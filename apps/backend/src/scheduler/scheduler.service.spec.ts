import { Region, RiotAccount } from '@prisma/client';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { RiotAccountRepository } from '../riot-accounts/riot-account.repository';
import { LoggerService } from '../logger/logger.service';
import { SchedulerService } from './scheduler.service';

describe('SchedulerService', () => {
  const makeMockRiotAccountRepo = (
    overrides: Partial<Record<'findAllActive', jest.Mock>>,
  ): RiotAccountRepository =>
    ({
      findAllActive: jest.fn(),
      ...overrides,
    }) as unknown as RiotAccountRepository;

  const makeMockQueue = (
    overrides: Partial<Record<'add', jest.Mock>>,
  ): Queue =>
    ({
      add: jest.fn(),
      ...overrides,
    }) as unknown as Queue;

  const makeMockRedis = (
    overrides: Partial<Record<'set', jest.Mock>>,
  ): Redis =>
    ({
      set: jest.fn(),
      ...overrides,
    }) as unknown as Redis;

  const makeMockLogger = (): LoggerService =>
    ({
      info: jest.fn(),
      debug: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    }) as unknown as LoggerService;

  const createMockRiotAccount = (id: string): RiotAccount => ({
    id,
    userId: 'u-1',
    puuid: `puuid-${id}`,
    gameName: 'Player',
    tagLine: 'NA1',
    region: Region.BR1,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  });

  it('empty accounts list → no redis.set or queue.add calls', async () => {
    const findAllActive = jest.fn().mockResolvedValue([]);
    const set = jest.fn();
    const add = jest.fn();

    const service = new SchedulerService(
      makeMockRiotAccountRepo({ findAllActive }),
      makeMockQueue({ add }),
      makeMockRedis({ set }),
      makeMockLogger(),
    );

    await service.tick();

    expect(findAllActive).toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
  });

  it('two accounts, redis returns OK for first and null for second → only first account enqueued', async () => {
    const account1 = createMockRiotAccount('ra-1');
    const account2 = createMockRiotAccount('ra-2');
    const findAllActive = jest.fn().mockResolvedValue([account1, account2]);
    const set = jest
      .fn()
      .mockResolvedValueOnce('OK') // first account: cooldown not active
      .mockResolvedValueOnce(null); // second account: cooldown active (key exists)
    const add = jest.fn().mockResolvedValue(undefined);

    const service = new SchedulerService(
      makeMockRiotAccountRepo({ findAllActive }),
      makeMockQueue({ add }),
      makeMockRedis({ set }),
      makeMockLogger(),
    );

    await service.tick();

    expect(findAllActive).toHaveBeenCalled();
    expect(set).toHaveBeenCalledTimes(2);
    expect(set).toHaveBeenCalledWith('riot-sync:cooldown:ra-1', '1', 'EX', 240, 'NX');
    expect(set).toHaveBeenCalledWith('riot-sync:cooldown:ra-2', '1', 'EX', 240, 'NX');
    expect(add).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledWith('sync', { riotAccountId: 'ra-1' }, { jobId: 'ra-1' });
  });

  it('all accounts have active cooldown → no queue.add calls', async () => {
    const account1 = createMockRiotAccount('ra-1');
    const account2 = createMockRiotAccount('ra-2');
    const findAllActive = jest.fn().mockResolvedValue([account1, account2]);
    const set = jest.fn().mockResolvedValue(null); // both in cooldown
    const add = jest.fn();

    const service = new SchedulerService(
      makeMockRiotAccountRepo({ findAllActive }),
      makeMockQueue({ add }),
      makeMockRedis({ set }),
      makeMockLogger(),
    );

    await service.tick();

    expect(set).toHaveBeenCalledTimes(2);
    expect(add).not.toHaveBeenCalled();
  });

  it('all accounts pass cooldown → all enqueued', async () => {
    const account1 = createMockRiotAccount('ra-1');
    const account2 = createMockRiotAccount('ra-2');
    const findAllActive = jest.fn().mockResolvedValue([account1, account2]);
    const set = jest.fn().mockResolvedValue('OK');
    const add = jest.fn().mockResolvedValue(undefined);

    const service = new SchedulerService(
      makeMockRiotAccountRepo({ findAllActive }),
      makeMockQueue({ add }),
      makeMockRedis({ set }),
      makeMockLogger(),
    );

    await service.tick();

    expect(add).toHaveBeenCalledTimes(2);
    expect(add).toHaveBeenCalledWith('sync', { riotAccountId: 'ra-1' }, { jobId: 'ra-1' });
    expect(add).toHaveBeenCalledWith('sync', { riotAccountId: 'ra-2' }, { jobId: 'ra-2' });
  });
});
