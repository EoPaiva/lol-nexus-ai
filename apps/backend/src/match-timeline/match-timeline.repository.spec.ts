import { PrismaService } from '../prisma/prisma.service';
import { MatchTimelineRepository } from './match-timeline.repository';

describe('MatchTimelineRepository', () => {
  const makePrisma = (
    overrides: Partial<Record<'upsert' | 'findUnique', jest.Mock>>,
  ): PrismaService =>
    ({
      matchTimeline: { upsert: jest.fn(), findUnique: jest.fn(), ...overrides },
    }) as unknown as PrismaService;

  it('upsert delega para prisma.matchTimeline.upsert e retorna undefined', async () => {
    const upsert = jest.fn().mockResolvedValue({ matchId: 'm1', rawData: { test: true } });
    const repo = new MatchTimelineRepository(makePrisma({ upsert }));

    const result = await repo.upsert('m1', { test: true });

    expect(upsert).toHaveBeenCalledWith({
      where: { matchId: 'm1' },
      create: { matchId: 'm1', rawData: { test: true } },
      update: { rawData: { test: true } },
    });
    expect(result).toBeUndefined();
  });

  it('findByMatchId delega para prisma.matchTimeline.findUnique', async () => {
    const mockTimeline = { matchId: 'm1', rawData: { test: true }, createdAt: new Date(), updatedAt: new Date(), deletedAt: null };
    const findUnique = jest.fn().mockResolvedValue(mockTimeline);
    const repo = new MatchTimelineRepository(makePrisma({ findUnique }));

    const result = await repo.findByMatchId('m1');

    expect(findUnique).toHaveBeenCalledWith({ where: { matchId: 'm1' } });
    expect(result).toEqual(mockTimeline);
  });

  it('findByMatchId retorna null quando timeline não existe', async () => {
    const findUnique = jest.fn().mockResolvedValue(null);
    const repo = new MatchTimelineRepository(makePrisma({ findUnique }));

    const result = await repo.findByMatchId('nonexistent');

    expect(findUnique).toHaveBeenCalledWith({ where: { matchId: 'nonexistent' } });
    expect(result).toBeNull();
  });
});
