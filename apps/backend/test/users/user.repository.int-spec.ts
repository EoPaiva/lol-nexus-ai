import { Test, TestingModule } from '@nestjs/testing';
import { AppConfigModule } from '../../src/config/app-config.module';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import { UserRepository } from '../../src/users/user.repository';

describe('UserRepository (integração)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let repository: UserRepository;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, PrismaModule],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    repository = new UserRepository(prisma);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  afterEach(async () => {
    await prisma.riotAccount.deleteMany();
    await prisma.user.deleteMany();
  });

  it('cria e encontra usuário por discordId', async () => {
    const created = await repository.create({ discordId: '123456789' });
    const found = await repository.findByDiscordId('123456789');
    expect(found?.id).toBe(created.id);
  });

  it('retorna null quando não existe', async () => {
    expect(await repository.findByDiscordId('nao-existe')).toBeNull();
  });

  it('não retorna usuário soft-deletado', async () => {
    const created = await repository.create({ discordId: '999' });
    await repository.softDelete(created.id);
    expect(await repository.findByDiscordId('999')).toBeNull();
    expect(await repository.findById(created.id)).toBeNull();
  });
});
