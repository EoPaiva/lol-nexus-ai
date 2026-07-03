import { Region } from '@prisma/client';
import { Test, TestingModule } from '@nestjs/testing';
import { AppConfigModule } from '../../src/config/app-config.module';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { RiotAccountRepository } from '../../src/riot-accounts/riot-account.repository';
import { UserRepository } from '../../src/users/user.repository';

describe('RiotAccountRepository (integração)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let repository: RiotAccountRepository;
  let users: UserRepository;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, PrismaModule],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    repository = new RiotAccountRepository(prisma);
    users = new UserRepository(prisma);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  afterEach(async () => {
    await prisma.riotAccount.deleteMany();
    await prisma.user.deleteMany();
  });

  it('cria e encontra conta ativa por puuid', async () => {
    const user = await users.create({ discordId: 'd1' });
    const created = await repository.create({
      userId: user.id, puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva', region: Region.BR1,
    });
    const found = await repository.findActiveByPuuid('p1');
    expect(found?.id).toBe(created.id);
  });

  it('encontra conta ativa por userId', async () => {
    const user = await users.create({ discordId: 'd2' });
    const created = await repository.create({
      userId: user.id, puuid: 'p2', gameName: 'uPaiva2', tagLine: 'Paiva', region: Region.BR1,
    });
    const found = await repository.findActiveByUserId(user.id);
    expect(found?.id).toBe(created.id);
  });

  it('softDelete tombstona o puuid e libera o valor original para reuso', async () => {
    const user = await users.create({ discordId: 'd3' });
    const created = await repository.create({
      userId: user.id, puuid: 'p3', gameName: 'uPaiva3', tagLine: 'Paiva', region: Region.BR1,
    });

    await repository.softDelete(created.id);
    expect(await repository.findActiveByPuuid('p3')).toBeNull();

    // o mesmo puuid original agora pode ser reutilizado num novo vinculo sem violar o @unique
    const recreated = await repository.create({
      userId: user.id, puuid: 'p3', gameName: 'uPaiva3', tagLine: 'Paiva', region: Region.BR1,
    });
    expect(recreated.puuid).toBe('p3');
  });
});
