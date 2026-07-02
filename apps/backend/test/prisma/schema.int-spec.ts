import { Test, TestingModule } from '@nestjs/testing';
import { AppConfigModule } from '../../src/config/app-config.module';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';

describe('Schema Prisma (integração)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, PrismaModule],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  afterEach(async () => {
    await prisma.matchParticipant.deleteMany();
    await prisma.match.deleteMany();
    await prisma.riotAccount.deleteMany();
    await prisma.user.deleteMany();
  });

  it('cria usuário com conta Riot vinculada', async () => {
    const user = await prisma.user.create({
      data: {
        discordId: '111222333',
        riotAccounts: {
          create: {
            puuid: 'puuid-teste-1',
            gameName: 'Faker',
            tagLine: 'BR1',
            region: 'BR1',
          },
        },
      },
      include: { riotAccounts: true },
    });

    expect(user.riotAccounts).toHaveLength(1);
    expect(user.riotAccounts[0].puuid).toBe('puuid-teste-1');
  });

  it('impede discordId duplicado', async () => {
    await prisma.user.create({ data: { discordId: 'dup-1' } });
    await expect(prisma.user.create({ data: { discordId: 'dup-1' } })).rejects.toThrow();
  });

  it('impede participante duplicado na mesma partida', async () => {
    await prisma.match.create({
      data: {
        id: 'BR1_1',
        queueId: 420,
        gameCreation: new Date(),
        gameDuration: 1800,
        gameVersion: '16.13.1',
        rawData: {},
      },
    });
    const participant = {
      matchId: 'BR1_1',
      puuid: 'p1',
      championId: 157,
      championName: 'Yasuo',
      teamId: 100,
      lane: 'MIDDLE',
      win: true,
      kills: 10,
      deaths: 2,
      assists: 8,
      cs: 220,
      goldEarned: 14000,
      visionScore: 21,
      totalDamageToChampions: 25000,
    };
    await prisma.matchParticipant.create({ data: participant });
    await expect(prisma.matchParticipant.create({ data: participant })).rejects.toThrow();
  });
});
