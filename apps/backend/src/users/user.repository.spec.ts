import { PrismaService } from '../prisma/prisma.service';
import { UserRepository } from './user.repository';

describe('UserRepository', () => {
  const makePrisma = (
    overrides?: Partial<Record<'findUniqueOrThrow' | 'update' | 'create', jest.Mock>>,
  ): PrismaService =>
    ({
      user: {
        findUniqueOrThrow: jest.fn(),
        update: jest.fn(),
        create: jest.fn(),
        ...overrides,
      },
    }) as unknown as PrismaService;

  it('softDelete tombstona o discordId original junto com deletedAt', async () => {
    const findUnique = jest.fn().mockResolvedValue({ id: 'u1', discordId: '123456789' });
    const update = jest.fn().mockResolvedValue({ id: 'u1' });
    const repo = new UserRepository(makePrisma({ findUniqueOrThrow: findUnique, update }));

    await repo.softDelete('u1');

    expect(findUnique).toHaveBeenCalledWith({ where: { id: 'u1' } });
    expect(update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { deletedAt: expect.any(Date), discordId: 'deleted:u1:123456789' },
    });
  });

  describe('create', () => {
    it('cria usuário com guildId quando fornecido', async () => {
      const create = jest.fn().mockResolvedValue({
        id: 'u1',
        discordId: '123456789',
        guildId: 'guild1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      });
      const repo = new UserRepository(makePrisma({ create }));

      await repo.create({ discordId: '123456789', guildId: 'guild1' });

      expect(create).toHaveBeenCalledWith({
        data: { discordId: '123456789', guildId: 'guild1' },
      });
    });

    it('cria usuário sem guildId quando não fornecido', async () => {
      const create = jest.fn().mockResolvedValue({
        id: 'u1',
        discordId: '123456789',
        guildId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      });
      const repo = new UserRepository(makePrisma({ create }));

      await repo.create({ discordId: '123456789' });

      expect(create).toHaveBeenCalledWith({
        data: { discordId: '123456789' },
      });
    });
  });

  describe('updateGuildId', () => {
    it('atualiza guildId do usuário', async () => {
      const update = jest.fn().mockResolvedValue({
        id: 'u1',
        discordId: '123456789',
        guildId: 'guild1',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      });
      const repo = new UserRepository(makePrisma({ update }));

      await repo.updateGuildId('u1', 'guild1');

      expect(update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { guildId: 'guild1' },
      });
    });
  });
});
