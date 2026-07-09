import { CoachAdvice } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CoachAdviceRepository } from './coach-advice.repository';

describe('CoachAdviceRepository', () => {
  const makePrisma = (
    overrides?: Partial<Record<'findUnique' | 'findMany' | 'create', jest.Mock>>,
  ): PrismaService =>
    ({
      coachAdvice: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        ...overrides,
      },
    }) as unknown as PrismaService;

  describe('findByMatchAndAccount', () => {
    it('queries Prisma with correct unique key', async () => {
      const findUnique = jest.fn().mockResolvedValue(null);
      const repo = new CoachAdviceRepository(makePrisma({ findUnique }));

      await repo.findByMatchAndAccount('m1', 'ra1');

      expect(findUnique).toHaveBeenCalledWith({
        where: { riotAccountId_matchId: { riotAccountId: 'ra1', matchId: 'm1' } },
      });
    });

    it('returns coach advice when found', async () => {
      const mockAdvice: CoachAdvice = {
        id: 'ca1',
        riotAccountId: 'ra1',
        matchId: 'm1',
        summary: 'Good game',
        analysis: { mistakes: [], strengths: [] },
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };
      const findUnique = jest.fn().mockResolvedValue(mockAdvice);
      const repo = new CoachAdviceRepository(makePrisma({ findUnique }));

      const result = await repo.findByMatchAndAccount('m1', 'ra1');

      expect(result).toEqual(mockAdvice);
    });

    it('returns null when not found', async () => {
      const findUnique = jest.fn().mockResolvedValue(null);
      const repo = new CoachAdviceRepository(makePrisma({ findUnique }));

      const result = await repo.findByMatchAndAccount('m1', 'ra1');

      expect(result).toBeNull();
    });
  });

  describe('findRecentSummaries', () => {
    it('queries with correct conditions and ordering', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const repo = new CoachAdviceRepository(makePrisma({ findMany }));

      await repo.findRecentSummaries('ra1', 'excludeMatchId', 3);

      expect(findMany).toHaveBeenCalledWith({
        where: { riotAccountId: 'ra1', matchId: { not: 'excludeMatchId' } },
        orderBy: { createdAt: 'desc' },
        take: 3,
        select: { summary: true },
      });
    });

    it('returns summaries in descending order by createdAt', async () => {
      const mockRows = [
        { summary: 'Summary 1' },
        { summary: 'Summary 2' },
        { summary: 'Summary 3' },
      ];
      const findMany = jest.fn().mockResolvedValue(mockRows);
      const repo = new CoachAdviceRepository(makePrisma({ findMany }));

      const result = await repo.findRecentSummaries('ra1', 'excludeId', 3);

      expect(result).toEqual(['Summary 1', 'Summary 2', 'Summary 3']);
    });

    it('returns empty array when no summaries found', async () => {
      const findMany = jest.fn().mockResolvedValue([]);
      const repo = new CoachAdviceRepository(makePrisma({ findMany }));

      const result = await repo.findRecentSummaries('ra1', 'excludeId', 3);

      expect(result).toEqual([]);
    });

    it('respects limit parameter', async () => {
      const mockRows = [{ summary: 'Summary 1' }, { summary: 'Summary 2' }];
      const findMany = jest.fn().mockResolvedValue(mockRows);
      const repo = new CoachAdviceRepository(makePrisma({ findMany }));

      const result = await repo.findRecentSummaries('ra1', 'excludeId', 2);

      expect(result).toHaveLength(2);
      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 2 }),
      );
    });
  });

  describe('create', () => {
    it('creates coach advice with provided data', async () => {
      const mockCreated: CoachAdvice = {
        id: 'ca1',
        riotAccountId: 'ra1',
        matchId: 'm1',
        summary: 'Good game',
        analysis: { mistakes: [], strengths: [] },
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };
      const create = jest.fn().mockResolvedValue(mockCreated);
      const repo = new CoachAdviceRepository(makePrisma({ create }));

      const result = await repo.create({
        riotAccountId: 'ra1',
        matchId: 'm1',
        summary: 'Good game',
        analysis: { mistakes: [], strengths: [] },
      });

      expect(create).toHaveBeenCalledWith({
        data: {
          riotAccountId: 'ra1',
          matchId: 'm1',
          summary: 'Good game',
          analysis: { mistakes: [], strengths: [] },
        },
      });
      expect(result).toEqual(mockCreated);
    });
  });
});
