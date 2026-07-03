import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { MatchRepository } from './match.repository';

describe('MatchRepository', () => {
  let repository: MatchRepository;
  let prisma: PrismaService;

  beforeEach(async () => {
    const mockPrisma = {
      match: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      matchParticipant: {
        createMany: jest.fn(),
      },
      $transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MatchRepository,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    repository = module.get<MatchRepository>(MatchRepository);
    prisma = module.get<PrismaService>(PrismaService);
  });

  describe('exists', () => {
    it('retorna true quando match existe', async () => {
      jest.spyOn(prisma.match, 'findUnique').mockResolvedValue({ id: 'BR1_123' } as any);
      const result = await repository.exists('BR1_123');
      expect(result).toBe(true);
      expect(prisma.match.findUnique).toHaveBeenCalledWith({
        where: { id: 'BR1_123' },
        select: { id: true },
      });
    });

    it('retorna false quando match não existe', async () => {
      jest.spyOn(prisma.match, 'findUnique').mockResolvedValue(null);
      const result = await repository.exists('BR1_999');
      expect(result).toBe(false);
    });
  });

  describe('upsertWithParticipants', () => {
    it('chama transaction com upsert de match e createMany de participants', async () => {
      const mockTx = {
        match: { upsert: jest.fn().mockResolvedValue({}) },
        matchParticipant: { createMany: jest.fn().mockResolvedValue({}) },
      };
      jest.spyOn(prisma, '$transaction' as any).mockImplementation(async (fn) => {
        return fn(mockTx);
      });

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

      await repository.upsertWithParticipants(match, participants);

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(mockTx.match.upsert).toHaveBeenCalledWith({
        where: { id: 'BR1_123' },
        create: match,
        update: match,
      });
      expect(mockTx.matchParticipant.createMany).toHaveBeenCalledWith({
        data: participants.map((p) => ({ ...p, matchId: 'BR1_123' })),
        skipDuplicates: true,
      });
    });

    it('permite participantes sem riotAccountId (null)', async () => {
      const mockTx = {
        match: { upsert: jest.fn().mockResolvedValue({}) },
        matchParticipant: { createMany: jest.fn().mockResolvedValue({}) },
      };
      jest.spyOn(prisma, '$transaction' as any).mockImplementation(async (fn) => {
        return fn(mockTx);
      });

      const match = {
        id: 'BR1_456',
        queueId: 400,
        gameCreation: new Date(),
        gameDuration: 1200,
        gameVersion: '14.13.0',
        rawData: {},
      };

      const participants = [
        {
          riotAccountId: null,
          puuid: 'p2',
          championId: 2,
          championName: 'Ahri',
          teamId: 200,
          lane: 'MID',
          win: false,
          kills: 2,
          deaths: 5,
          assists: 3,
          cs: 150,
          goldEarned: 10000,
          visionScore: 15,
          totalDamageToChampions: 12000,
        },
      ];

      await repository.upsertWithParticipants(match, participants);

      expect(mockTx.matchParticipant.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({
            riotAccountId: null,
            matchId: 'BR1_456',
          }),
        ]),
        skipDuplicates: true,
      });
    });
  });
});
