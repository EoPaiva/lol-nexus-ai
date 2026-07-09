import { Test, TestingModule } from '@nestjs/testing';
import { AppConfigModule } from '../../src/config/app-config.module';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { CoachAdviceRepository } from '../../src/coach-advice/coach-advice.repository';
import { MatchRepository } from '../../src/matches/match.repository';
import { RiotAccountRepository } from '../../src/riot-accounts/riot-account.repository';
import { UserRepository } from '../../src/users/user.repository';
import { Region } from '@prisma/client';

describe('CoachAdviceRepository (integração)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let repository: CoachAdviceRepository;
  let matchRepository: MatchRepository;
  let riotAccounts: RiotAccountRepository;
  let users: UserRepository;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, PrismaModule],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    repository = new CoachAdviceRepository(prisma);
    matchRepository = new MatchRepository(prisma);
    riotAccounts = new RiotAccountRepository(prisma);
    users = new UserRepository(prisma);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  afterEach(async () => {
    // FK-safe cleanup order: coachAdvice → matchParticipant → match → riotAccount → user
    await prisma.coachAdvice.deleteMany();
    await prisma.matchParticipant.deleteMany();
    await prisma.match.deleteMany();
    await prisma.riotAccount.deleteMany();
    await prisma.user.deleteMany();
  });

  it('findByMatchAndAccount retorna null quando não existe', async () => {
    const result = await repository.findByMatchAndAccount('m1', 'ra1');

    expect(result).toBeNull();
  });

  it('findByMatchAndAccount retorna análise quando existe', async () => {
    const user = await users.create({ discordId: 'd1' });
    const account = await riotAccounts.create({
      userId: user.id,
      puuid: 'p1',
      gameName: 'TestPlayer',
      tagLine: 'Test',
      region: Region.BR1,
    });

    const match = {
      id: 'BR1_1234567890',
      queueId: 420,
      gameCreation: new Date('2026-07-03T10:00:00Z'),
      gameDuration: 1800,
      gameVersion: '14.13.1',
      rawData: { info: { participants: [] } },
    };

    const participants = [
      {
        riotAccountId: account.id,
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

    await matchRepository.upsertWithParticipants(match, participants);

    const analysis = {
      mistakes: ['Not warding'],
      strengths: ['Good CS'],
      nextSteps: ['Ward more'],
    };

    const created = await repository.create({
      riotAccountId: account.id,
      matchId: match.id,
      summary: 'Good game overall',
      analysis,
    });

    const result = await repository.findByMatchAndAccount(
      match.id,
      account.id,
    );

    expect(result).not.toBeNull();
    expect(result?.id).toBe(created.id);
    expect(result?.summary).toBe('Good game overall');
    expect(result?.analysis).toEqual(analysis);
  });

  it('findRecentSummaries retorna na ordem desc e respeita limit', async () => {
    const user = await users.create({ discordId: 'd2' });
    const account = await riotAccounts.create({
      userId: user.id,
      puuid: 'p2',
      gameName: 'TestPlayer2',
      tagLine: 'Test2',
      region: Region.NA1,
    });

    const matches = [
      {
        id: 'BR1_match1',
        queueId: 420,
        gameCreation: new Date('2026-07-01T10:00:00Z'),
        gameDuration: 1800,
        gameVersion: '14.13.1',
        rawData: {},
      },
      {
        id: 'BR1_match2',
        queueId: 420,
        gameCreation: new Date('2026-07-02T10:00:00Z'),
        gameDuration: 2400,
        gameVersion: '14.13.1',
        rawData: {},
      },
      {
        id: 'BR1_match3',
        queueId: 420,
        gameCreation: new Date('2026-07-03T10:00:00Z'),
        gameDuration: 1500,
        gameVersion: '14.13.1',
        rawData: {},
      },
      {
        id: 'BR1_current_match',
        queueId: 420,
        gameCreation: new Date('2026-07-04T10:00:00Z'),
        gameDuration: 1200,
        gameVersion: '14.13.1',
        rawData: {},
      },
    ];

    // Create all matches with participants
    for (const match of matches) {
      const participants = [
        {
          riotAccountId: account.id,
          puuid: 'p2',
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
      await matchRepository.upsertWithParticipants(match, participants);
    }

    // Create coach advice for each match (except current). createdAt has only
    // millisecond precision (TIMESTAMP(3)), so a small delay between inserts
    // guarantees distinct timestamps and deterministic ORDER BY createdAt DESC
    // even on fast CI runners where sequential inserts can land in the same ms.
    for (let i = 0; i < 3; i++) {
      await repository.create({
        riotAccountId: account.id,
        matchId: matches[i].id,
        summary: `Summary ${i + 1}`,
        analysis: { test: true },
      });
      await new Promise((resolve) => setTimeout(resolve, 5));
    }

    // Exclude the current match and get recent ones
    const result = await repository.findRecentSummaries(
      account.id,
      'BR1_current_match',
      10,
    );

    expect(result).toHaveLength(3);
    // Check ordering: most recent first (desc order)
    expect(result[0]).toBe('Summary 3');
    expect(result[1]).toBe('Summary 2');
    expect(result[2]).toBe('Summary 1');
  });

  it('findRecentSummaries respeita o limit', async () => {
    const user = await users.create({ discordId: 'd3' });
    const account = await riotAccounts.create({
      userId: user.id,
      puuid: 'p3',
      gameName: 'LimitPlayer',
      tagLine: 'Limit',
      region: Region.EUW1,
    });

    // Create 5 matches
    for (let i = 0; i < 5; i++) {
      const match = {
        id: `BR1_limit_match_${i}`,
        queueId: 420,
        gameCreation: new Date(`2026-07-0${i + 1}T10:00:00Z`),
        gameDuration: 1800,
        gameVersion: '14.13.1',
        rawData: {},
      };

      const participants = [
        {
          riotAccountId: account.id,
          puuid: 'p3',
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

      await matchRepository.upsertWithParticipants(match, participants);

      // Create coach advice
      await repository.create({
        riotAccountId: account.id,
        matchId: match.id,
        summary: `Summary ${i + 1}`,
        analysis: { test: true },
      });
    }

    // Request only 2 recent summaries
    const result = await repository.findRecentSummaries(
      account.id,
      'nonexistent',
      2,
    );

    expect(result).toHaveLength(2);
  });

  it('findRecentSummaries exclui a partida atual', async () => {
    const user = await users.create({ discordId: 'd4' });
    const account = await riotAccounts.create({
      userId: user.id,
      puuid: 'p4',
      gameName: 'ExcludePlayer',
      tagLine: 'Exclude',
      region: Region.KR,
    });

    const currentMatchId = 'BR1_current';
    const previousMatchId = 'BR1_previous';

    // Create both matches
    for (const matchId of [currentMatchId, previousMatchId]) {
      const match = {
        id: matchId,
        queueId: 420,
        gameCreation: new Date('2026-07-03T10:00:00Z'),
        gameDuration: 1800,
        gameVersion: '14.13.1',
        rawData: {},
      };

      const participants = [
        {
          riotAccountId: account.id,
          puuid: 'p4',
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

      await matchRepository.upsertWithParticipants(match, participants);
    }

    // Create coach advice for both
    await repository.create({
      riotAccountId: account.id,
      matchId: currentMatchId,
      summary: 'Current match summary',
      analysis: { test: true },
    });

    await repository.create({
      riotAccountId: account.id,
      matchId: previousMatchId,
      summary: 'Previous match summary',
      analysis: { test: true },
    });

    // Get summaries excluding current match
    const result = await repository.findRecentSummaries(
      account.id,
      currentMatchId,
      10,
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toBe('Previous match summary');
  });

  it('único constraint rejeita duplicata (riotAccountId, matchId)', async () => {
    const user = await users.create({ discordId: 'd5' });
    const account = await riotAccounts.create({
      userId: user.id,
      puuid: 'p5',
      gameName: 'DuplicatePlayer',
      tagLine: 'Duplicate',
      region: Region.JP1,
    });

    const match = {
      id: 'BR1_duplicate_test',
      queueId: 420,
      gameCreation: new Date('2026-07-03T10:00:00Z'),
      gameDuration: 1800,
      gameVersion: '14.13.1',
      rawData: {},
    };

    const participants = [
      {
        riotAccountId: account.id,
        puuid: 'p5',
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

    await matchRepository.upsertWithParticipants(match, participants);

    // Create first advice
    await repository.create({
      riotAccountId: account.id,
      matchId: match.id,
      summary: 'First summary',
      analysis: { test: true },
    });

    // Try to create duplicate - should reject
    await expect(
      repository.create({
        riotAccountId: account.id,
        matchId: match.id,
        summary: 'Duplicate summary',
        analysis: { test: true },
      }),
    ).rejects.toThrow();
  });
});
