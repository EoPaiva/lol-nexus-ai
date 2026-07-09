import { Test, TestingModule } from '@nestjs/testing';
import { AppConfigModule } from '../../src/config/app-config.module';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { GuildConfigRepository } from '../../src/guild-config/guild-config.repository';

describe('GuildConfigRepository (integração)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let repository: GuildConfigRepository;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, PrismaModule],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    repository = new GuildConfigRepository(prisma);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  afterEach(async () => {
    await prisma.guildConfig.deleteMany();
  });

  it('findByGuildId retorna null quando não existe', async () => {
    const result = await repository.findByGuildId('guild1');

    expect(result).toBeNull();
  });

  it('upsertNotificationChannel cria nova config na primeira chamada', async () => {
    const result = await repository.upsertNotificationChannel(
      'guild1',
      'channel1',
    );

    expect(result).not.toBeNull();
    expect(result.guildId).toBe('guild1');
    expect(result.notificationChannelId).toBe('channel1');
    expect(result.deletedAt).toBeNull();
  });

  it('upsertNotificationChannel atualiza na segunda chamada sem duplicar linha', async () => {
    // First call - create
    await repository.upsertNotificationChannel('guild1', 'channel1');

    // Second call - update
    const result = await repository.upsertNotificationChannel(
      'guild1',
      'channel2',
    );

    expect(result.notificationChannelId).toBe('channel2');

    // Verify only 1 row exists
    const allRows = await prisma.guildConfig.findMany({
      where: { guildId: 'guild1' },
    });

    expect(allRows).toHaveLength(1);
    expect(allRows[0].notificationChannelId).toBe('channel2');
  });

  it('findByGuildId retorna config criada', async () => {
    await repository.upsertNotificationChannel('guild2', 'channel1');

    const result = await repository.findByGuildId('guild2');

    expect(result).not.toBeNull();
    expect(result?.guildId).toBe('guild2');
    expect(result?.notificationChannelId).toBe('channel1');
  });
});
