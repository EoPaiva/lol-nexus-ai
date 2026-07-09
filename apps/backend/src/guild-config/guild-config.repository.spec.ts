import { GuildConfig } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GuildConfigRepository } from './guild-config.repository';

describe('GuildConfigRepository', () => {
  const makePrisma = (
    overrides?: Partial<
      Record<'findFirst' | 'upsert', jest.Mock>
    >,
  ): PrismaService =>
    ({
      guildConfig: {
        findFirst: jest.fn(),
        upsert: jest.fn(),
        ...overrides,
      },
    }) as unknown as PrismaService;

  describe('findByGuildId', () => {
    it('queries Prisma with correct where clause', async () => {
      const findFirst = jest.fn().mockResolvedValue(null);
      const repo = new GuildConfigRepository(makePrisma({ findFirst }));

      await repo.findByGuildId('guild1');

      expect(findFirst).toHaveBeenCalledWith({
        where: { guildId: 'guild1', deletedAt: null },
      });
    });

    it('returns guild config when found', async () => {
      const mockConfig: GuildConfig = {
        id: 'gc1',
        guildId: 'guild1',
        notificationChannelId: 'channel1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };
      const findFirst = jest.fn().mockResolvedValue(mockConfig);
      const repo = new GuildConfigRepository(makePrisma({ findFirst }));

      const result = await repo.findByGuildId('guild1');

      expect(result).toEqual(mockConfig);
    });

    it('returns null when not found', async () => {
      const findFirst = jest.fn().mockResolvedValue(null);
      const repo = new GuildConfigRepository(makePrisma({ findFirst }));

      const result = await repo.findByGuildId('guild1');

      expect(result).toBeNull();
    });
  });

  describe('upsertNotificationChannel', () => {
    it('calls upsert with correct arguments on first call (create)', async () => {
      const upsert = jest.fn().mockResolvedValue({
        id: 'gc1',
        guildId: 'guild1',
        notificationChannelId: 'channel1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      });
      const repo = new GuildConfigRepository(makePrisma({ upsert }));

      await repo.upsertNotificationChannel('guild1', 'channel1');

      expect(upsert).toHaveBeenCalledWith({
        where: { guildId: 'guild1' },
        create: { guildId: 'guild1', notificationChannelId: 'channel1' },
        update: { notificationChannelId: 'channel1' },
      });
    });

    it('returns created guild config', async () => {
      const mockConfig: GuildConfig = {
        id: 'gc1',
        guildId: 'guild1',
        notificationChannelId: 'channel1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };
      const upsert = jest.fn().mockResolvedValue(mockConfig);
      const repo = new GuildConfigRepository(makePrisma({ upsert }));

      const result = await repo.upsertNotificationChannel('guild1', 'channel1');

      expect(result).toEqual(mockConfig);
    });

    it('returns updated guild config with new channel id', async () => {
      const mockConfig: GuildConfig = {
        id: 'gc1',
        guildId: 'guild1',
        notificationChannelId: 'channel2',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };
      const upsert = jest.fn().mockResolvedValue(mockConfig);
      const repo = new GuildConfigRepository(makePrisma({ upsert }));

      const result = await repo.upsertNotificationChannel('guild1', 'channel2');

      expect(result.notificationChannelId).toBe('channel2');
    });
  });
});
