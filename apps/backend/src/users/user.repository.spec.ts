import { PrismaService } from '../prisma/prisma.service';
import { UserRepository } from './user.repository';

describe('UserRepository', () => {
  const makePrisma = (findUnique: jest.Mock, update: jest.Mock): PrismaService =>
    ({ user: { findUniqueOrThrow: findUnique, update } }) as unknown as PrismaService;

  it('softDelete tombstona o discordId original junto com deletedAt', async () => {
    const findUnique = jest.fn().mockResolvedValue({ id: 'u1', discordId: '123456789' });
    const update = jest.fn().mockResolvedValue({ id: 'u1' });
    const repo = new UserRepository(makePrisma(findUnique, update));

    await repo.softDelete('u1');

    expect(findUnique).toHaveBeenCalledWith({ where: { id: 'u1' } });
    expect(update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { deletedAt: expect.any(Date), discordId: 'deleted:u1:123456789' },
    });
  });
});
