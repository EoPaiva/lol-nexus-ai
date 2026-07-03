import { Test, TestingModule } from '@nestjs/testing';
import { AppConfigModule } from '../../src/config/app-config.module';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { MatchRepository } from '../../src/matches/match.repository';
import { RiotAccountRepository } from '../../src/riot-accounts/riot-account.repository';
import { UserRepository } from '../../src/users/user.repository';
import { Region } from '@prisma/client';

describe('MatchRepository (integração)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let repository: MatchRepository;
  let riotAccounts: RiotAccountRepository;
  let users: UserRepository;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, PrismaModule],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    repository = new MatchRepository(prisma);
    riotAccounts = new RiotAccountRepository(prisma);
    users = new UserRepository(prisma);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  afterEach(async () => {
    // FK-safe cleanup order: participants → matches → riotAccounts → users
    await prisma.matchParticipant.deleteMany();
    await prisma.match.deleteMany();
    await prisma.riotAccount.deleteMany();
    await prisma.user.deleteMany();
  });

  it('exists retorna false para partida inexistente', async () => {
    const result = await repository.exists('BR1_nonexistent_123');
    expect(result).toBe(false);
  });

  it('upsertWithParticipants cria match e participantes', async () => {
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
        teamId: 200,
        lane: 'MID',
        win: false,
        kills: 2,
        deaths: 5,
        assists: 3,
        cs: 200,
        goldEarned: 12000,
        visionScore: 20,
        totalDamageToChampions: 15000,
      },
    ];

    await repository.upsertWithParticipants(match, participants);

    // Verifica que o match foi criado
    expect(await repository.exists(matchId)).toBe(true);
    const createdMatch = await prisma.match.findUnique({ where: { id: matchId } });
    expect(createdMatch).toBeDefined();
    expect(createdMatch?.queueId).toBe(420);
    expect(createdMatch?.gameDuration).toBe(1800);

    // Verifica que os participantes foram criados
    const matchParticipants = await prisma.matchParticipant.findMany({ where: { matchId } });
    expect(matchParticipants).toHaveLength(2);
    expect(matchParticipants.some((p) => p.puuid === 'p1')).toBe(true);
    expect(matchParticipants.some((p) => p.puuid === 'p2')).toBe(true);
  });

  it('upsertWithParticipants atualiza match quando chamado novamente com mesmo id', async () => {
    const matchId = 'BR1_0987654321';
    const match1 = {
      id: matchId,
      queueId: 420,
      gameCreation: new Date('2026-07-03T10:00:00Z'),
      gameDuration: 1800,
      gameVersion: '14.13.1',
      rawData: { version: 1 },
    };

    const participants1 = [
      {
        riotAccountId: null,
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

    await repository.upsertWithParticipants(match1, participants1);
    let stored = await prisma.match.findUnique({ where: { id: matchId } });
    expect(stored?.gameVersion).toBe('14.13.1');

    // Chama novamente com dados atualizados
    const match2 = {
      ...match1,
      gameVersion: '14.14.0',
      rawData: { version: 2 },
    };

    await repository.upsertWithParticipants(match2, []);

    stored = await prisma.match.findUnique({ where: { id: matchId } });
    expect(stored?.gameVersion).toBe('14.14.0');
  });

  it('skipDuplicates evita erro ao reinserir mesmos participantes', async () => {
    const matchId = 'BR1_skipdup_123';
    const match = {
      id: matchId,
      queueId: 400,
      gameCreation: new Date(),
      gameDuration: 1200,
      gameVersion: '14.13.0',
      rawData: {},
    };

    const participants = [
      {
        riotAccountId: null,
        puuid: 'pduptest1',
        championId: 10,
        championName: 'Kayle',
        teamId: 100,
        lane: 'TOP',
        win: true,
        kills: 8,
        deaths: 1,
        assists: 5,
        cs: 300,
        goldEarned: 18000,
        visionScore: 30,
        totalDamageToChampions: 25000,
      },
    ];

    // Primeira chamada: cria match e participante
    await repository.upsertWithParticipants(match, participants);
    let storedParticipants = await prisma.matchParticipant.findMany({ where: { matchId } });
    expect(storedParticipants).toHaveLength(1);

    // Segunda chamada com os mesmos participantes: skipDuplicates evita erro
    await repository.upsertWithParticipants(match, participants);
    storedParticipants = await prisma.matchParticipant.findMany({ where: { matchId } });
    expect(storedParticipants).toHaveLength(1); // Ainda é 1, não duplicou
  });
});
