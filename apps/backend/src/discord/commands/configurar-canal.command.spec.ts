import { ChatInputCommandInteraction } from 'discord.js';
import { EmbedFactory } from '../ui/embed-factory';
import { ConfigurarCanalCommand } from './configurar-canal.command';

describe('ConfigurarCanalCommand', () => {
  let deferReplyMock: jest.Mock;
  let editReplyMock: jest.Mock;
  let getChannelMock: jest.Mock;

  const makeInteraction = (
    channelId: string | null = null,
    guildId: string | null = null,
  ): ChatInputCommandInteraction => {
    deferReplyMock = jest.fn().mockResolvedValue(undefined);
    editReplyMock = jest.fn().mockResolvedValue(undefined);
    getChannelMock = jest.fn().mockReturnValue(
      channelId !== null ? { id: channelId } : null,
    );
    return {
      user: { id: 'd1' },
      options: { getChannel: getChannelMock },
      deferReply: deferReplyMock,
      editReply: editReplyMock,
      guildId,
    } as unknown as ChatInputCommandInteraction;
  };

  it('salva o canal e responde com sucesso quando guildId existe', async () => {
    const upsertMock = jest.fn().mockResolvedValue({
      guildId: 'g1',
      notificationChannelId: 'c1',
    });
    const guildConfigs = { upsertNotificationChannel: upsertMock };
    const command = new ConfigurarCanalCommand(
      guildConfigs as never,
      new EmbedFactory(),
    );
    const interaction = makeInteraction('c1', 'g1');

    await command.execute(interaction);

    expect(deferReplyMock).toHaveBeenCalled();
    expect(getChannelMock).toHaveBeenCalledWith('canal', true);
    expect(upsertMock).toHaveBeenCalledWith('g1', 'c1');
    expect(editReplyMock).toHaveBeenCalledWith(
      expect.objectContaining({ embeds: expect.any(Array) }),
    );
    const call = editReplyMock.mock.calls[0][0];
    expect(call.embeds[0].data.title).toBe('Canal configurado!');
  });

  it('responde com erro quando guildId é nulo sem chamar upsert', async () => {
    const upsertMock = jest.fn();
    const guildConfigs = { upsertNotificationChannel: upsertMock };
    const command = new ConfigurarCanalCommand(
      guildConfigs as never,
      new EmbedFactory(),
    );
    const interaction = makeInteraction('c1', null);

    await command.execute(interaction);

    expect(deferReplyMock).toHaveBeenCalled();
    expect(upsertMock).not.toHaveBeenCalled();
    expect(editReplyMock).toHaveBeenCalledWith(
      expect.objectContaining({ embeds: expect.any(Array) }),
    );
    const call = editReplyMock.mock.calls[0][0];
    expect(call.embeds[0].data.title).toMatch(/erro/i);
  });

  it('responde com erro e não lança quando repository falha', async () => {
    const upsertMock = jest.fn().mockRejectedValue(new Error('DB error'));
    const guildConfigs = { upsertNotificationChannel: upsertMock };
    const command = new ConfigurarCanalCommand(
      guildConfigs as never,
      new EmbedFactory(),
    );
    const interaction = makeInteraction('c1', 'g1');

    await expect(command.execute(interaction)).resolves.not.toThrow();
    expect(editReplyMock).toHaveBeenCalledWith(
      expect.objectContaining({ embeds: expect.any(Array) }),
    );
    const call = editReplyMock.mock.calls[0][0];
    expect(call.embeds[0].data.title).toMatch(/erro/i);
  });
});
