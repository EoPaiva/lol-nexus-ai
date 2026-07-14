import { ChatInputCommandInteraction } from 'discord.js';
import { EmbedFactory } from '../ui/embed-factory';
import type { PlayerProfileDto } from '../../profile/profile-engine';
import { PerfilCommand } from './perfil.command';

describe('PerfilCommand', () => {
  const makeInteraction = (): ChatInputCommandInteraction =>
    ({ user: { id: 'd1' }, reply: jest.fn().mockResolvedValue(undefined) }) as unknown as ChatInputCommandInteraction;

  const emptyProfile: PlayerProfileDto = { hasEnoughData: false, global: null, byChampion: [], byLane: [], byQueue: [] };

  it('orienta a usar /vincular quando nao ha conta vinculada, sem consultar o ProfileService', async () => {
    const linking = { getProfile: jest.fn().mockResolvedValue(null) };
    const profileService = { buildProfile: jest.fn().mockResolvedValue(emptyProfile) };
    const command = new PerfilCommand(linking as never, profileService as never, new EmbedFactory());
    const interaction = makeInteraction();

    await command.execute(interaction);

    const call = (interaction.reply as jest.Mock).mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/\/vincular/);
    expect(profileService.buildProfile).not.toHaveBeenCalled();
  });

  it('busca o perfil de desempenho pelo id da conta e responde com o embed de playerProfile', async () => {
    const account = { id: 'acc-1', gameName: 'uPaiva', tagLine: 'Paiva', region: 'BR1' };
    const linking = { getProfile: jest.fn().mockResolvedValue(account) };
    const profile: PlayerProfileDto = { ...emptyProfile };
    const profileService = { buildProfile: jest.fn().mockResolvedValue(profile) };
    const embeds = new EmbedFactory();
    const playerProfileSpy = jest.spyOn(embeds, 'playerProfile');
    const command = new PerfilCommand(linking as never, profileService as never, embeds);
    const interaction = makeInteraction();

    await command.execute(interaction);

    expect(profileService.buildProfile).toHaveBeenCalledWith('acc-1');
    expect(playerProfileSpy).toHaveBeenCalledWith(account, profile);

    const call = (interaction.reply as jest.Mock).mock.calls[0][0];
    expect(call.embeds[0]).toBe(playerProfileSpy.mock.results[0].value);
  });
});
