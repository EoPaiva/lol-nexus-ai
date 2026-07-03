import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { RankedEntryRepository } from './ranked-entry.repository';

describe('RankedEntryRepository', () => {
  let repository: RankedEntryRepository;
  let prisma: PrismaService;

  beforeEach(async () => {
    const mockPrisma = {
      rankedEntry: {
        upsert: jest.fn(),
      },
      $transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RankedEntryRepository,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    repository = module.get<RankedEntryRepository>(RankedEntryRepository);
    prisma = module.get<PrismaService>(PrismaService);
  });

  describe('upsertMany', () => {
    it('chama transaction com array de upserts', async () => {
      const mockUpsertCalls: any[] = [];
      jest.spyOn(prisma.rankedEntry, 'upsert').mockImplementation((arg) => {
        mockUpsertCalls.push(arg);
        return Promise.resolve({} as any);
      });

      jest.spyOn(prisma, '$transaction' as any).mockImplementation(async (calls) => {
        const results = await Promise.all(calls);
        return results;
      });

      const riotAccountId = 'acc123';
      const entries = [
        { queueType: 'RANKED_SOLO_5x5', tier: 'GOLD', rank: 'II', leaguePoints: 50, wins: 100, losses: 80 },
        { queueType: 'RANKED_FLEX_SR', tier: 'SILVER', rank: 'I', leaguePoints: 75, wins: 50, losses: 40 },
      ];

      await repository.upsertMany(riotAccountId, entries);

      expect(prisma.$transaction).toHaveBeenCalled();
      const transactionArg = (prisma.$transaction as jest.Mock).mock.calls[0][0];
      expect(transactionArg).toHaveLength(2);
    });

    it('usa compound unique riotAccountId_queueType para where clause', async () => {
      const upsertCalls: any[] = [];
      jest.spyOn(prisma.rankedEntry, 'upsert').mockImplementation((arg) => {
        upsertCalls.push(arg);
        return Promise.resolve({} as any);
      });

      jest.spyOn(prisma, '$transaction' as any).mockImplementation(async (calls) => {
        await Promise.all(calls);
      });

      const riotAccountId = 'acc456';
      const entries = [
        { queueType: 'RANKED_SOLO_5x5', tier: 'PLATINUM', rank: 'IV', leaguePoints: 0, wins: 200, losses: 150 },
      ];

      await repository.upsertMany(riotAccountId, entries);

      const transactionArg = (prisma.$transaction as jest.Mock).mock.calls[0][0];
      expect(transactionArg[0].where).toEqual({
        riotAccountId_queueType: { riotAccountId: 'acc456', queueType: 'RANKED_SOLO_5x5' },
      });
    });

    it('retorna undefined após sucesso', async () => {
      jest.spyOn(prisma.rankedEntry, 'upsert').mockResolvedValue({} as any);
      jest.spyOn(prisma, '$transaction' as any).mockResolvedValue([{}, {}]);

      const result = await repository.upsertMany('acc789', [
        { queueType: 'RANKED_SOLO_5x5', tier: 'GOLD', rank: 'III', leaguePoints: 25, wins: 100, losses: 90 },
      ]);

      expect(result).toBeUndefined();
    });
  });
});
