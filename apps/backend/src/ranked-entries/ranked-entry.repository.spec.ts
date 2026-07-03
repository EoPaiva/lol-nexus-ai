import { PrismaService } from '../prisma/prisma.service';
import { RankedEntryRepository } from './ranked-entry.repository';

describe('RankedEntryRepository', () => {
  const makePrisma = (overrides: { upsert?: jest.Mock; $transaction?: jest.Mock }): PrismaService =>
    ({
      rankedEntry: { upsert: jest.fn(), ...overrides },
      $transaction: overrides.$transaction ?? jest.fn(),
    }) as unknown as PrismaService;

  describe('upsertMany', () => {
    it('chama transaction com array de upserts', async () => {
      const upsert = jest.fn().mockReturnValue(Promise.resolve({}));
      const $transaction = jest.fn().mockImplementation((calls: unknown[]) => Promise.all(calls));
      const repo = new RankedEntryRepository(makePrisma({ upsert, $transaction }));

      const entries = [
        { queueType: 'RANKED_SOLO_5x5', tier: 'GOLD', rank: 'II', leaguePoints: 50, wins: 100, losses: 80 },
        { queueType: 'RANKED_FLEX_SR', tier: 'SILVER', rank: 'I', leaguePoints: 75, wins: 50, losses: 40 },
      ];

      await repo.upsertMany('acc123', entries);

      expect($transaction).toHaveBeenCalled();
      const transactionArg = $transaction.mock.calls[0][0];
      expect(transactionArg).toHaveLength(2);
    });

    it('usa compound unique riotAccountId_queueType para where clause', async () => {
      const upsert = jest.fn().mockReturnValue(Promise.resolve({}));
      const $transaction = jest.fn().mockImplementation((calls: unknown[]) => Promise.all(calls));
      const repo = new RankedEntryRepository(makePrisma({ upsert, $transaction }));

      const entries = [
        { queueType: 'RANKED_SOLO_5x5', tier: 'PLATINUM', rank: 'IV', leaguePoints: 0, wins: 200, losses: 150 },
      ];

      await repo.upsertMany('acc456', entries);

      expect(upsert).toHaveBeenCalledWith({
        where: { riotAccountId_queueType: { riotAccountId: 'acc456', queueType: 'RANKED_SOLO_5x5' } },
        create: { riotAccountId: 'acc456', ...entries[0] },
        update: entries[0],
      });
    });

    it('retorna undefined após sucesso', async () => {
      const upsert = jest.fn().mockReturnValue(Promise.resolve({}));
      const $transaction = jest.fn().mockResolvedValue([{}]);
      const repo = new RankedEntryRepository(makePrisma({ upsert, $transaction }));

      const result = await repo.upsertMany('acc789', [
        { queueType: 'RANKED_SOLO_5x5', tier: 'GOLD', rank: 'III', leaguePoints: 25, wins: 100, losses: 90 },
      ]);

      expect(result).toBeUndefined();
    });
  });
});
