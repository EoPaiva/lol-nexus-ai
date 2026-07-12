import { PrismaService } from '../prisma/prisma.service';
import { RankedEntryRepository } from './ranked-entry.repository';

describe('RankedEntryRepository', () => {
  const makePrisma = (overrides: {
    upsert?: jest.Mock;
    findMany?: jest.Mock;
    $transaction?: jest.Mock;
  }): PrismaService =>
    ({
      rankedEntry: { upsert: jest.fn(), findMany: jest.fn(), ...overrides },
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

    it('descarta campos extras da resposta real da Riot API (League-V4 traz puuid/veteran/inactive/freshBlood/hotStreak/leagueId/summonerId, que nao existem no schema RankedEntry)', async () => {
      const upsert = jest.fn().mockReturnValue(Promise.resolve({}));
      const $transaction = jest.fn().mockImplementation((calls: unknown[]) => Promise.all(calls));
      const repo = new RankedEntryRepository(makePrisma({ upsert, $transaction }));

      const entryWithExtraFields = {
        queueType: 'RANKED_SOLO_5x5',
        tier: 'EMERALD',
        rank: 'IV',
        leaguePoints: 10,
        wins: 2,
        losses: 3,
        puuid: 'g82T2Rx7hBFYAvm8WH_-n8YMIGYBQH_H3flveqAZ4oo7vFRe3oeWjhaPnsKZGY_TZjJ3MtPpqZVKlg',
        leagueId: 'some-league-id',
        summonerId: 'some-summoner-id',
        veteran: false,
        inactive: false,
        freshBlood: false,
        hotStreak: false,
      };

      await repo.upsertMany('acc999', [entryWithExtraFields]);

      expect(upsert).toHaveBeenCalledWith({
        where: { riotAccountId_queueType: { riotAccountId: 'acc999', queueType: 'RANKED_SOLO_5x5' } },
        create: {
          riotAccountId: 'acc999',
          queueType: 'RANKED_SOLO_5x5',
          tier: 'EMERALD',
          rank: 'IV',
          leaguePoints: 10,
          wins: 2,
          losses: 3,
        },
        update: {
          queueType: 'RANKED_SOLO_5x5',
          tier: 'EMERALD',
          rank: 'IV',
          leaguePoints: 10,
          wins: 2,
          losses: 3,
        },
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

  describe('findByRiotAccountId', () => {
    it('retorna array vazio se conta nao tem ranked entries ativas', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const repo = new RankedEntryRepository(makePrisma({ findMany }));

      const result = await repo.findByRiotAccountId('acc123');

      expect(findMany).toHaveBeenCalledWith({
        where: { riotAccountId: 'acc123', deletedAt: null },
      });
      expect(result).toEqual([]);
    });

    it('retorna ranked entries ativas para conta', async () => {
      const entries = [
        {
          id: 'entry1',
          riotAccountId: 'acc123',
          queueType: 'RANKED_SOLO_5x5',
          tier: 'GOLD',
          rank: 'II',
          leaguePoints: 50,
          wins: 100,
          losses: 80,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
        {
          id: 'entry2',
          riotAccountId: 'acc123',
          queueType: 'RANKED_FLEX_SR',
          tier: 'SILVER',
          rank: 'I',
          leaguePoints: 75,
          wins: 50,
          losses: 40,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      ];
      const findMany = jest.fn().mockResolvedValue(entries);
      const repo = new RankedEntryRepository(makePrisma({ findMany }));

      const result = await repo.findByRiotAccountId('acc123');

      expect(findMany).toHaveBeenCalledWith({
        where: { riotAccountId: 'acc123', deletedAt: null },
      });
      expect(result).toEqual(entries);
    });

    it('nao retorna entries deletadas', async () => {
      const entries = [
        {
          id: 'entry1',
          riotAccountId: 'acc123',
          queueType: 'RANKED_SOLO_5x5',
          tier: 'GOLD',
          rank: 'II',
          leaguePoints: 50,
          wins: 100,
          losses: 80,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      ];
      const findMany = jest.fn().mockResolvedValue(entries);
      const repo = new RankedEntryRepository(makePrisma({ findMany }));

      await repo.findByRiotAccountId('acc123');

      // Verifica que a query filtra por deletedAt: null
      expect(findMany).toHaveBeenCalledWith({
        where: { riotAccountId: 'acc123', deletedAt: null },
      });
    });
  });
});
