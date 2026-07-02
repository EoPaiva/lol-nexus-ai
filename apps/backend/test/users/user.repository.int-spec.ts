import { PrismaService } from '../../src/prisma/prisma.service';
import { UserRepository } from '../../src/users/user.repository';

describe('UserRepository (integração)', () => {
  let prisma: PrismaService;
  let repository: UserRepository;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new UserRepository(prisma);
  });

  afterEach(async () => {
    await prisma.riotAccount.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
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
