import { Region } from '@prisma/client';
import { AccountLinkingService } from './account-linking.service';
import { RiotAccountAlreadyLinkedError } from './riot-account-already-linked.error';

describe('AccountLinkingService.linkAccount', () => {
  let users: { findByDiscordId: jest.Mock; create: jest.Mock; updateGuildId: jest.Mock };
  let riotAccounts: { findActiveByPuuid: jest.Mock; findActiveByUserId: jest.Mock; create: jest.Mock; softDelete: jest.Mock };
  let riotGateway: { getAccountByRiotId: jest.Mock };
  let service: AccountLinkingService;

  beforeEach(() => {
    users = { findByDiscordId: jest.fn(), create: jest.fn(), updateGuildId: jest.fn() };
    riotAccounts = { findActiveByPuuid: jest.fn(), findActiveByUserId: jest.fn(), create: jest.fn(), softDelete: jest.fn() };
    riotGateway = { getAccountByRiotId: jest.fn() };
    service = new AccountLinkingService(users as never, riotAccounts as never, riotGateway as never);
  });

  it('cria o usuario se ele nao existir, depois vincula a conta Riot', async () => {
    users.findByDiscordId.mockResolvedValue(null);
    users.create.mockResolvedValue({ id: 'u1', discordId: 'd1' });
    riotGateway.getAccountByRiotId.mockResolvedValue({ puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva' });
    riotAccounts.findActiveByPuuid.mockResolvedValue(null);
    riotAccounts.findActiveByUserId.mockResolvedValue(null);
    riotAccounts.create.mockResolvedValue({ id: 'ra1', userId: 'u1', puuid: 'p1' });

    const result = await service.linkAccount('d1', 'uPaiva', 'Paiva', 'BR1');

    expect(users.create).toHaveBeenCalledWith({ discordId: 'd1' });
    expect(riotGateway.getAccountByRiotId).toHaveBeenCalledWith('uPaiva', 'Paiva', 'BR1');
    expect(riotAccounts.create).toHaveBeenCalledWith({
      userId: 'u1', puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva', region: Region.BR1,
    });
    expect(result).toEqual({ id: 'ra1', userId: 'u1', puuid: 'p1' });
  });

  it('reutiliza o usuario existente sem recria-lo', async () => {
    users.findByDiscordId.mockResolvedValue({ id: 'u1', discordId: 'd1' });
    riotGateway.getAccountByRiotId.mockResolvedValue({ puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva' });
    riotAccounts.findActiveByPuuid.mockResolvedValue(null);
    riotAccounts.findActiveByUserId.mockResolvedValue(null);
    riotAccounts.create.mockResolvedValue({ id: 'ra1' });

    await service.linkAccount('d1', 'uPaiva', 'Paiva', 'BR1');

    expect(users.create).not.toHaveBeenCalled();
  });

  it('lanca RiotAccountAlreadyLinkedError se o puuid ja pertence a outro usuario', async () => {
    users.findByDiscordId.mockResolvedValue({ id: 'u1', discordId: 'd1' });
    riotGateway.getAccountByRiotId.mockResolvedValue({ puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva' });
    riotAccounts.findActiveByPuuid.mockResolvedValue({ id: 'ra-outro', userId: 'u2' });

    await expect(service.linkAccount('d1', 'uPaiva', 'Paiva', 'BR1')).rejects.toThrow(RiotAccountAlreadyLinkedError);
    expect(riotAccounts.create).not.toHaveBeenCalled();
  });

  it('soft-deleta o vinculo ativo anterior antes de criar um novo', async () => {
    users.findByDiscordId.mockResolvedValue({ id: 'u1', discordId: 'd1' });
    riotGateway.getAccountByRiotId.mockResolvedValue({ puuid: 'p-novo', gameName: 'Novo', tagLine: 'BR1' });
    riotAccounts.findActiveByPuuid.mockResolvedValue(null);
    riotAccounts.findActiveByUserId.mockResolvedValue({ id: 'ra-antigo', puuid: 'p-antigo' });
    riotAccounts.create.mockResolvedValue({ id: 'ra-novo' });

    await service.linkAccount('d1', 'Novo', 'BR1', 'BR1');

    expect(riotAccounts.softDelete).toHaveBeenCalledWith('ra-antigo');
    expect(riotAccounts.create).toHaveBeenCalled();
  });

  it('nao duplica se o vinculo ativo ja e exatamente a mesma conta', async () => {
    users.findByDiscordId.mockResolvedValue({ id: 'u1', discordId: 'd1' });
    riotGateway.getAccountByRiotId.mockResolvedValue({ puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva' });
    const existing = { id: 'ra1', userId: 'u1', puuid: 'p1' };
    riotAccounts.findActiveByPuuid.mockResolvedValue(existing);
    riotAccounts.findActiveByUserId.mockResolvedValue(existing);

    const result = await service.linkAccount('d1', 'uPaiva', 'Paiva', 'BR1');

    expect(riotAccounts.softDelete).not.toHaveBeenCalled();
    expect(riotAccounts.create).not.toHaveBeenCalled();
    expect(result).toBe(existing);
  });

  it('persiste guildId ao criar novo usuario', async () => {
    users.findByDiscordId.mockResolvedValue(null);
    users.create.mockResolvedValue({ id: 'u1', discordId: 'd1', guildId: 'g1' });
    riotGateway.getAccountByRiotId.mockResolvedValue({ puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva' });
    riotAccounts.findActiveByPuuid.mockResolvedValue(null);
    riotAccounts.findActiveByUserId.mockResolvedValue(null);
    riotAccounts.create.mockResolvedValue({ id: 'ra1', userId: 'u1', puuid: 'p1' });

    await service.linkAccount('d1', 'uPaiva', 'Paiva', 'BR1', 'g1');

    expect(users.create).toHaveBeenCalledWith({ discordId: 'd1', guildId: 'g1' });
  });

  it('atualiza guildId quando usuario ja existe e guildId e diferente', async () => {
    users.findByDiscordId.mockResolvedValue({ id: 'u1', discordId: 'd1', guildId: 'g1' });
    users.updateGuildId.mockResolvedValue({ id: 'u1', discordId: 'd1', guildId: 'g2' });
    riotGateway.getAccountByRiotId.mockResolvedValue({ puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva' });
    riotAccounts.findActiveByPuuid.mockResolvedValue(null);
    riotAccounts.findActiveByUserId.mockResolvedValue(null);
    riotAccounts.create.mockResolvedValue({ id: 'ra1', userId: 'u1', puuid: 'p1' });

    await service.linkAccount('d1', 'uPaiva', 'Paiva', 'BR1', 'g2');

    expect(users.updateGuildId).toHaveBeenCalledWith('u1', 'g2');
  });

  it('nao atualiza guildId quando guildId e null (nao sobrescreve valor existente)', async () => {
    users.findByDiscordId.mockResolvedValue({ id: 'u1', discordId: 'd1', guildId: 'g1' });
    riotGateway.getAccountByRiotId.mockResolvedValue({ puuid: 'p1', gameName: 'uPaiva', tagLine: 'Paiva' });
    riotAccounts.findActiveByPuuid.mockResolvedValue(null);
    riotAccounts.findActiveByUserId.mockResolvedValue(null);
    riotAccounts.create.mockResolvedValue({ id: 'ra1', userId: 'u1', puuid: 'p1' });

    await service.linkAccount('d1', 'uPaiva', 'Paiva', 'BR1', null);

    expect(users.updateGuildId).not.toHaveBeenCalled();
  });
});

describe('AccountLinkingService.getProfile', () => {
  it('retorna null se o usuario nao existe', async () => {
    const users = { findByDiscordId: jest.fn().mockResolvedValue(null) };
    const riotAccounts = { findActiveByUserId: jest.fn() };
    const service = new AccountLinkingService(users as never, riotAccounts as never, {} as never);

    await expect(service.getProfile('d1')).resolves.toBeNull();
    expect(riotAccounts.findActiveByUserId).not.toHaveBeenCalled();
  });

  it('retorna null se o usuario existe mas nao tem vinculo ativo', async () => {
    const users = { findByDiscordId: jest.fn().mockResolvedValue({ id: 'u1' }) };
    const riotAccounts = { findActiveByUserId: jest.fn().mockResolvedValue(null) };
    const service = new AccountLinkingService(users as never, riotAccounts as never, {} as never);

    await expect(service.getProfile('d1')).resolves.toBeNull();
  });

  it('retorna a conta ativa quando existe', async () => {
    const account = { id: 'ra1', gameName: 'uPaiva', tagLine: 'Paiva' };
    const users = { findByDiscordId: jest.fn().mockResolvedValue({ id: 'u1' }) };
    const riotAccounts = { findActiveByUserId: jest.fn().mockResolvedValue(account) };
    const service = new AccountLinkingService(users as never, riotAccounts as never, {} as never);

    await expect(service.getProfile('d1')).resolves.toBe(account);
  });
});
