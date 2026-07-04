import { PrismaService } from '../prisma/prisma.service';
import { MatchRepository } from './match.repository';

describe('MatchRepository', () => {
  const makePrisma = (overrides: {
    findUnique?: jest.Mock;
    upsert?: jest.Mock;
    createMany?: jest.Mock;
    $transaction?: jest.Mock;
  }): PrismaService =>
    ({
      match: { findUnique: overrides.findUnique ?? jest.fn(), upsert: overrides.upsert ?? jest.fn() },
      matchParticipant: { createMany: overrides.createMany ?? jest.fn() },
      $transaction: overrides.$transaction ?? jest.fn(),
    }) as unknown as PrismaService;

  describe('exists', () => {
    it('retorna true quando match existe', async () => {
      const findUnique = jest.fn().mockResolvedValue({ id: 'BR1_123' });
      const repo = new MatchRepository(makePrisma({ findUnique }));

      const result = await repo.exists('BR1_123');

      expect(result).toBe(true);
      expect(findUnique).toHaveBeenCalledWith({ where: { id: 'BR1_123' }, select: { id: true } });
    });

    it('retorna false quando match não existe', async () => {
      const findUnique = jest.fn().mockResolvedValue(null);
      const repo = new MatchRepository(makePrisma({ findUnique }));

      const result = await repo.exists('BR1_999');

      expect(result).toBe(false);
    });
  });

  describe('findById', () => {
    it('retorna o match completo quando existe', async () => {
      const mockMatch = {
        id: 'BR1_123',
        queueId: 420,
        gameCreation: new Date('2026-07-03T10:00:00Z'),
        gameDuration: 1800,
        gameVersion: '14.13.1',
        rawData: { test: true },
        createdAt: new Date('2026-07-03T10:30:00Z'),
        updatedAt: new Date('2026-07-03T10:30:00Z'),
        deletedAt: null,
      };
      const findUnique = jest.fn().mockResolvedValue(mockMatch);
      const repo = new MatchRepository(makePrisma({ findUnique }));

      const result = await repo.findById('BR1_123');

      expect(result).toEqual(mockMatch);
      expect(findUnique).toHaveBeenCalledWith({ where: { id: 'BR1_123' } });
    });

    it('retorna null quando match não existe', async () => {
      const findUnique = jest.fn().mockResolvedValue(null);
      const repo = new MatchRepository(makePrisma({ findUnique }));

      const result = await repo.findById('BR1_999');

      expect(result).toBeNull();
    });
  });

  describe('upsertWithParticipants', () => {
    const match = {
      id: 'BR1_123',
      queueId: 420,
      gameCreation: new Date('2026-07-03T10:00:00Z'),
      gameDuration: 1800,
      gameVersion: '14.13.1',
      rawData: { test: true },
    };

    const participants = [
      {
        riotAccountId: 'acc1',
        puuid: 'p1',
        championId: 1,
        championName: 'Annie',
        teamId: 100,
        lane: 'MID',
        win: true,
        kills: 5,
        deaths: 2,
        assists: 10,
        cs: 250,
        goldEarned: 15000,
        visionScore: 25,
        totalDamageToChampions: 20000,
      },
    ];

    it('chama transaction com upsert de match e createMany de participants', async () => {
      const txUpsert = jest.fn().mockResolvedValue({});
      const txCreateMany = jest.fn().mockResolvedValue({});
      const $transaction = jest.fn().mockImplementation((fn: (tx: unknown) => Promise<unknown>) =>
        fn({ match: { upsert: txUpsert }, matchParticipant: { createMany: txCreateMany } }),
      );
      const repo = new MatchRepository(makePrisma({ $transaction }));

      await repo.upsertWithParticipants(match, participants);

      expect($transaction).toHaveBeenCalled();
      expect(txUpsert).toHaveBeenCalledWith({ where: { id: 'BR1_123' }, create: match, update: match });
      expect(txCreateMany).toHaveBeenCalledWith({
        data: participants.map((p) => ({ ...p, matchId: 'BR1_123' })),
        skipDuplicates: true,
      });
    });

    it('permite participantes sem riotAccountId (null)', async () => {
      const txUpsert = jest.fn().mockResolvedValue({});
      const txCreateMany = jest.fn().mockResolvedValue({});
      const $transaction = jest.fn().mockImplementation((fn: (tx: unknown) => Promise<unknown>) =>
        fn({ match: { upsert: txUpsert }, matchParticipant: { createMany: txCreateMany } }),
      );
      const repo = new MatchRepository(makePrisma({ $transaction }));

      const nullAccountMatch = { ...match, id: 'BR1_456' };
      const nullAccountParticipants = [{ ...participants[0], riotAccountId: null, puuid: 'p2' }];

      await repo.upsertWithParticipants(nullAccountMatch, nullAccountParticipants);

      expect(txCreateMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([expect.objectContaining({ riotAccountId: null, matchId: 'BR1_456' })]),
        skipDuplicates: true,
      });
    });
  });
});
