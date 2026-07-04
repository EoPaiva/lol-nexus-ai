import { Test, TestingModule } from '@nestjs/testing';
import { AppConfigModule } from '../../src/config/app-config.module';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { MatchParticipantRepository } from '../../src/match-participants/match-participant.repository';
import { MatchRepository } from '../../src/matches/match.repository';
import { RiotAccountRepository } from '../../src/riot-accounts/riot-account.repository';
import { UserRepository } from '../../src/users/user.repository';
import { Region } from '@prisma/client';

describe('MatchParticipantRepository (integração)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let repository: MatchParticipantRepository;
  let matchRepository: MatchRepository;
  let riotAccounts: RiotAccountRepository;
  let users: UserRepository;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, PrismaModule],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    repository = new MatchParticipantRepository(prisma);
    matchRepository = new MatchRepository(prisma);
    riotAccounts = new RiotAccountRepository(prisma);
    users = new UserRepository(prisma);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  afterEach(async () => {
    // FK-safe cleanup order: matchParticipant → match → riotAccount → user
    await prisma.matchParticipant.deleteMany();
    await prisma.match.deleteMany();
    await prisma.riotAccount.deleteMany();
    await prisma.user.deleteMany();
  });

  it('findByMatchId retorna participantes de uma partida', async () => {
    const user = await users.create({ discordId: 'd1' });
    const account = await riotAccounts.create({
      userId: user.id,
      puuid: 'p1',
      gameName: 'TestPlayer',
      tagLine: 'Test',
      region: Region.BR1,
    });

    const matchId = 'BR1_1234567890';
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
      {
        riotAccountId: null,
        puuid: 'p2',
        championId: 2,
        championName: 'Ahri',
        teamId: 100,
        lane: 'SUPPORT',
        win: true,
        kills: 2,
        deaths: 1,
        assists: 15,
        cs: 50,
        goldEarned: 8000,
        visionScore: 40,
        totalDamageToChampions: 5000,
      },
      {
        riotAccountId: null,
        puuid: 'p3',
        championId: 3,
        championName: 'Akali',
        teamId: 200,
        lane: 'TOP',
        win: false,
        kills: 1,
        deaths: 5,
        assists: 2,
        cs: 150,
        goldEarned: 10000,
        visionScore: 15,
        totalDamageToChampions: 8000,
      },
      {
        riotAccountId: null,
        puuid: 'p4',
        championId: 4,
        championName: 'Ashe',
        teamId: 200,
        lane: 'ADC',
        win: false,
        kills: 3,
        deaths: 4,
        assists: 1,
        cs: 200,
        goldEarned: 12000,
        visionScore: 20,
        totalDamageToChampions: 15000,
      },
    ];

    await matchRepository.upsertWithParticipants(match, participants);

    const result = await repository.findByMatchId(matchId);

    expect(result).toHaveLength(4);
    expect(result.some((p) => p.puuid === 'p1')).toBe(true);
    expect(result.some((p) => p.puuid === 'p2')).toBe(true);
    expect(result.some((p) => p.puuid === 'p3')).toBe(true);
    expect(result.some((p) => p.puuid === 'p4')).toBe(true);
  });

  it('findRecentByRiotAccountId retorna participantes ordenados por gameCreation desc', async () => {
    const user = await users.create({ discordId: 'd2' });
    const account = await riotAccounts.create({
      userId: user.id,
      puuid: 'ptest',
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
          puuid: 'ptest',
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

    // Exclude the current match and get recent ones
    const result = await repository.findRecentByRiotAccountId(account.id, 'BR1_current_match', 10);

    expect(result).toHaveLength(3);
    // Check ordering: newest first
    expect(result[0].match.gameCreation).toEqual(new Date('2026-07-03T10:00:00Z'));
    expect(result[1].match.gameCreation).toEqual(new Date('2026-07-02T10:00:00Z'));
    expect(result[2].match.gameCreation).toEqual(new Date('2026-07-01T10:00:00Z'));
  });

  it('findRecentByRiotAccountId respeita o limit', async () => {
    const user = await users.create({ discordId: 'd3' });
    const account = await riotAccounts.create({
      userId: user.id,
      puuid: 'plimit',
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
          puuid: 'plimit',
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

    // Request only 2 recent matches
    const result = await repository.findRecentByRiotAccountId(account.id, 'nonexistent', 2);

    expect(result).toHaveLength(2);
  });

  it('findRecentByRiotAccountId retorna array vazio quando nenhum histórico', async () => {
    const result = await repository.findRecentByRiotAccountId('nonexistent_account', 'any_match', 10);

    expect(result).toEqual([]);
  });
});
