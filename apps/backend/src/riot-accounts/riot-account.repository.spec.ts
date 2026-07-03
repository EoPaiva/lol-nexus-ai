import { Region } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RiotAccountRepository } from './riot-account.repository';

describe('RiotAccountRepository', () => {
  const makePrisma = (
    overrides: Partial<Record<'create' | 'findFirst' | 'findUniqueOrThrow' | 'update', jest.Mock>>,
  ): PrismaService =>
    ({
      riotAccount: { create: jest.fn(), findFirst: jest.fn(), findUniqueOrThrow: jest.fn(), update: jest.fn(), ...overrides },
    }) as unknown as PrismaService;

  it('create delega para prisma.riotAccount.create', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'ra1' });
    const repo = new RiotAccountRepository(makePrisma({ create }));

    await repo.create({ userId: 'u1', puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva', region: Region.BR1 });

    expect(create).toHaveBeenCalledWith({
      data: { userId: 'u1', puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva', region: Region.BR1 },
    });
  });

  it('findActiveByPuuid filtra por deletedAt null', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const repo = new RiotAccountRepository(makePrisma({ findFirst }));

    await repo.findActiveByPuuid('p1');

    expect(findFirst).toHaveBeenCalledWith({ where: { puuid: 'p1', deletedAt: null } });
  });

  it('findActiveByUserId filtra por deletedAt null', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const repo = new RiotAccountRepository(makePrisma({ findFirst }));

    await repo.findActiveByUserId('u1');

    expect(findFirst).toHaveBeenCalledWith({ where: { userId: 'u1', deletedAt: null } });
  });

  it('softDelete tombstona o puuid original junto com deletedAt', async () => {
    const findUniqueOrThrow = jest.fn().mockResolvedValue({ id: 'ra1', puuid: 'p1' });
    const update = jest.fn().mockResolvedValue({ id: 'ra1' });
    const repo = new RiotAccountRepository(makePrisma({ findUniqueOrThrow, update }));

    await repo.softDelete('ra1');

    expect(update).toHaveBeenCalledWith({
      where: { id: 'ra1' },
      data: { deletedAt: expect.any(Date), puuid: 'deleted:ra1:p1' },
    });
  });

  it('findAllActive returns all active riot accounts (deletedAt is null)', async () => {
    const mockAccounts = [
      { id: 'ra1', puuid: 'puuid1', userId: 'u1', gameName: 'Player1', tagLine: 'NA1', region: Region.BR1, createdAt: new Date(), updatedAt: new Date(), deletedAt: null },
      { id: 'ra2', puuid: 'puuid2', userId: 'u2', gameName: 'Player2', tagLine: 'NA2', region: Region.NA1, createdAt: new Date(), updatedAt: new Date(), deletedAt: null },
    ];
    const findMany = jest.fn().mockResolvedValue(mockAccounts);
    const prisma = {
      riotAccount: { create: jest.fn(), findFirst: jest.fn(), findUniqueOrThrow: jest.fn(), update: jest.fn(), findMany },
    } as unknown as PrismaService;
    const repo = new RiotAccountRepository(prisma);

    const result = await repo.findAllActive();

    expect(findMany).toHaveBeenCalledWith({ where: { deletedAt: null } });
    expect(result).toEqual(mockAccounts);
  });

  it('findAllActive returns empty array when no active accounts exist', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = {
      riotAccount: { create: jest.fn(), findFirst: jest.fn(), findUniqueOrThrow: jest.fn(), update: jest.fn(), findMany },
    } as unknown as PrismaService;
    const repo = new RiotAccountRepository(prisma);

    const result = await repo.findAllActive();

    expect(findMany).toHaveBeenCalledWith({ where: { deletedAt: null } });
    expect(result).toEqual([]);
  });

  it('findActiveById returns active account by id', async () => {
    const mockAccount = {
      id: 'ra1',
      puuid: 'puuid1',
      userId: 'u1',
      gameName: 'Player1',
      tagLine: 'NA1',
      region: Region.BR1,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };
    const findFirst = jest.fn().mockResolvedValue(mockAccount);
    const prisma = {
      riotAccount: { create: jest.fn(), findFirst, findUniqueOrThrow: jest.fn(), update: jest.fn(), findMany: jest.fn() },
    } as unknown as PrismaService;
    const repo = new RiotAccountRepository(prisma);

    const result = await repo.findActiveById('ra1');

    expect(findFirst).toHaveBeenCalledWith({ where: { id: 'ra1', deletedAt: null } });
    expect(result).toEqual(mockAccount);
  });

  it('findActiveById returns null if account not found', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const prisma = {
      riotAccount: { create: jest.fn(), findFirst, findUniqueOrThrow: jest.fn(), update: jest.fn(), findMany: jest.fn() },
    } as unknown as PrismaService;
    const repo = new RiotAccountRepository(prisma);

    const result = await repo.findActiveById('nonexistent');

    expect(findFirst).toHaveBeenCalledWith({ where: { id: 'nonexistent', deletedAt: null } });
    expect(result).toBeNull();
  });

  it('findActiveById does not return a soft-deleted (tombstoned) account', async () => {
    // Because findFirst is called with deletedAt: null in the where clause, Prisma
    // itself excludes soft-deleted rows. This test asserts the query shape so a
    // soft-deleted account (tombstoned puuid) can never be loaded and used
    // downstream (e.g. by RiotSyncService) with its mangled puuid.
    const findFirst = jest.fn().mockResolvedValue(null);
    const prisma = {
      riotAccount: { create: jest.fn(), findFirst, findUniqueOrThrow: jest.fn(), update: jest.fn(), findMany: jest.fn() },
    } as unknown as PrismaService;
    const repo = new RiotAccountRepository(prisma);

    const result = await repo.findActiveById('soft-deleted-id');

    expect(findFirst).toHaveBeenCalledWith({ where: { id: 'soft-deleted-id', deletedAt: null } });
    expect(result).toBeNull();
  });
});
