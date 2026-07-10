import { Test, TestingModule } from '@nestjs/testing';
import { AppConfigModule } from '../../src/config/app-config.module';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { MatchTimelineRepository } from '../../src/match-timeline/match-timeline.repository';
import { MatchRepository } from '../../src/matches/match.repository';
import { RiotAccountRepository } from '../../src/riot-accounts/riot-account.repository';
import { UserRepository } from '../../src/users/user.repository';
import { Region } from '@prisma/client';

describe('MatchTimelineRepository (integração)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let repository: MatchTimelineRepository;
  let matchRepository: MatchRepository;
  let riotAccounts: RiotAccountRepository;
  let users: UserRepository;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, PrismaModule],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    repository = new MatchTimelineRepository(prisma);
    matchRepository = new MatchRepository(prisma);
    riotAccounts = new RiotAccountRepository(prisma);
    users = new UserRepository(prisma);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  afterEach(async () => {
    // FK-safe cleanup order: matchTimeline → match → riotAccount → user
    await prisma.matchTimeline.deleteMany();
    await prisma.matchParticipant.deleteMany();
    await prisma.match.deleteMany();
    await prisma.riotAccount.deleteMany();
    await prisma.user.deleteMany();
  });

  it('upsert cria uma nova MatchTimeline quando não existe', async () => {
    const user = await users.create({ discordId: 'd1' });
    const account = await riotAccounts.create({
      userId: user.id,
      puuid: 'p1',
      gameName: 'TestPlayer',
      tagLine: 'Test',
      region: Region.BR1,
    });

    const matchId = 'BR1_timeline_test_1';
    const match = {
      id: matchId,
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

    const rawTimeline = {
      metadata: { matchId, participants: ['p1'] },
      info: { frameInterval: 60000, frames: [] },
    };

    await repository.upsert(matchId, rawTimeline);

    const count = await prisma.matchTimeline.count({ where: { matchId } });
    expect(count).toBe(1);

    const result = await repository.findByMatchId(matchId);
    expect(result).not.toBeNull();
    expect(result?.matchId).toBe(matchId);
    expect(result?.rawData).toEqual(rawTimeline);
  });

  it('upsert atualiza uma MatchTimeline existente (não duplica)', async () => {
    const user = await users.create({ discordId: 'd2' });
    const account = await riotAccounts.create({
      userId: user.id,
      puuid: 'p2',
      gameName: 'TestPlayer2',
      tagLine: 'Test2',
      region: Region.BR1,
    });

    const matchId = 'BR1_timeline_test_2';
    const match = {
      id: matchId,
      queueId: 420,
      gameCreation: new Date('2026-07-03T10:00:00Z'),
      gameDuration: 1800,
      gameVersion: '14.13.1',
      rawData: { info: { participants: [] } },
    };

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

    const rawTimeline1 = {
      metadata: { matchId, participants: ['p2'] },
      info: { frameInterval: 60000, frames: [{ timestamp: 0, participantFrames: [] }] },
    };

    await repository.upsert(matchId, rawTimeline1);

    let count = await prisma.matchTimeline.count({ where: { matchId } });
    expect(count).toBe(1);

    // Upsert again with different data
    const rawTimeline2 = {
      metadata: { matchId, participants: ['p2'] },
      info: { frameInterval: 60000, frames: [{ timestamp: 0, participantFrames: [] }, { timestamp: 60000, participantFrames: [] }] },
    };

    await repository.upsert(matchId, rawTimeline2);

    // Still 1 row, not 2
    count = await prisma.matchTimeline.count({ where: { matchId } });
    expect(count).toBe(1);

    const result = await repository.findByMatchId(matchId);
    expect(result?.rawData).toEqual(rawTimeline2);
  });

  it('findByMatchId retorna null quando MatchTimeline não existe', async () => {
    const result = await repository.findByMatchId('nonexistent_match');

    expect(result).toBeNull();
  });

  it('findByMatchId retorna o registro correto com todos os campos', async () => {
    const user = await users.create({ discordId: 'd3' });
    const account = await riotAccounts.create({
      userId: user.id,
      puuid: 'p3',
      gameName: 'TestPlayer3',
      tagLine: 'Test3',
      region: Region.BR1,
    });

    const matchId = 'BR1_timeline_test_3';
    const match = {
      id: matchId,
      queueId: 420,
      gameCreation: new Date('2026-07-03T10:00:00Z'),
      gameDuration: 1800,
      gameVersion: '14.13.1',
      rawData: { info: { participants: [] } },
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

    const rawTimeline = {
      metadata: { matchId, participants: ['p3'] },
      info: { frameInterval: 60000, frames: [{ timestamp: 0, participantFrames: [] }] },
    };

    await repository.upsert(matchId, rawTimeline);

    const result = await repository.findByMatchId(matchId);

    expect(result).not.toBeNull();
    expect(result?.matchId).toBe(matchId);
    expect(result?.rawData).toEqual(rawTimeline);
    expect(result?.createdAt).toBeInstanceOf(Date);
    expect(result?.updatedAt).toBeInstanceOf(Date);
    expect(result?.deletedAt).toBeNull();
  });
});
