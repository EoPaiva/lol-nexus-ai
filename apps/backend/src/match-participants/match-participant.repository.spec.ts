import { MatchParticipant } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MatchParticipantRepository } from './match-participant.repository';

describe('MatchParticipantRepository', () => {
  const makePrisma = (
    overrides: Partial<Record<'findMany', jest.Mock>>,
  ): PrismaService =>
    ({
      matchParticipant: { findMany: jest.fn(), ...overrides },
    }) as unknown as PrismaService;

  it('findByMatchId queries Prisma with matchId', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const repo = new MatchParticipantRepository(makePrisma({ findMany }));

    await repo.findByMatchId('m1');

    expect(findMany).toHaveBeenCalledWith({ where: { matchId: 'm1' } });
  });

  it('findByMatchId returns participants', async () => {
    const mockParticipants: MatchParticipant[] = [
      {
        id: 'mp1',
        matchId: 'm1',
        riotAccountId: 'ra1',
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
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      },
    ];
    const findMany = jest.fn().mockResolvedValue(mockParticipants);
    const repo = new MatchParticipantRepository(makePrisma({ findMany }));

    const result = await repo.findByMatchId('m1');

    expect(result).toEqual(mockParticipants);
  });

  it('findRecentByRiotAccountId queries with correct conditions and ordering', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const repo = new MatchParticipantRepository(makePrisma({ findMany }));

    await repo.findRecentByRiotAccountId('ra1', 'excludeMatchId', 10);

    expect(findMany).toHaveBeenCalledWith({
      where: { riotAccountId: 'ra1', matchId: { not: 'excludeMatchId' } },
      include: { match: true },
      orderBy: { match: { gameCreation: 'desc' } },
      take: 10,
    });
  });

  it('findRecentByRiotAccountId returns participants with match data', async () => {
    const mockParticipants = [
      {
        id: 'mp1',
        matchId: 'm1',
        riotAccountId: 'ra1',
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
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
        match: {
          id: 'm1',
          queueId: 420,
          gameCreation: new Date('2026-07-03T10:00:00Z'),
          gameDuration: 1800,
          gameVersion: '14.13.1',
          rawData: {},
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      },
    ];
    const findMany = jest.fn().mockResolvedValue(mockParticipants);
    const repo = new MatchParticipantRepository(makePrisma({ findMany }));

    const result = await repo.findRecentByRiotAccountId('ra1', 'excludeId', 10);

    expect(result).toEqual(mockParticipants);
    expect(result[0].match.gameCreation).toEqual(new Date('2026-07-03T10:00:00Z'));
  });

  it('findHistoryByRiotAccountId queries with correct conditions and ordering including all participants', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const repo = new MatchParticipantRepository(makePrisma({ findMany }));

    await repo.findHistoryByRiotAccountId('ra1', 10);

    expect(findMany).toHaveBeenCalledWith({
      where: { riotAccountId: 'ra1' },
      include: { match: { include: { participants: true } } },
      orderBy: { match: { gameCreation: 'desc' } },
      take: 10,
    });
  });

  it('findHistoryByRiotAccountId returns empty array when no history exists', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const repo = new MatchParticipantRepository(makePrisma({ findMany }));

    const result = await repo.findHistoryByRiotAccountId('ra1', 10);

    expect(result).toEqual([]);
  });
});
