import { ChatInputCommandInteraction } from 'discord.js';
import { EmbedFactory } from '../ui/embed-factory';
import { PerfilCommand } from './perfil.command';

describe('PerfilCommand', () => {
  const makeInteraction = (): ChatInputCommandInteraction =>
    ({ user: { id: 'd1' }, reply: jest.fn().mockResolvedValue(undefined) }) as unknown as ChatInputCommandInteraction;

  it('mostra o perfil vinculado quando existe', async () => {
    const linking = { getProfile: jest.fn().mockResolvedValue({ gameName: 'uPaiva', tagLine: 'Paiva', region: 'BR1' }) };
    const command = new PerfilCommand(linking as never, new EmbedFactory());
    const interaction = makeInteraction();

    await command.execute(interaction);

    const call = (interaction.reply as jest.Mock).mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/uPaiva#Paiva/);
  });

  it('orienta a usar /vincular quando nao ha perfil', async () => {
    const linking = { getProfile: jest.fn().mockResolvedValue(null) };
    const command = new PerfilCommand(linking as never, new EmbedFactory());
    const interaction = makeInteraction();

    await command.execute(interaction);

    const call = (interaction.reply as jest.Mock).mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/\/vincular/);
  });
});
