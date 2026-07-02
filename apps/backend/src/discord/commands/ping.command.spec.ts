import { ChatInputCommandInteraction } from 'discord.js';
import { EmbedFactory } from '../ui/embed-factory';
import { PingCommand } from './ping.command';

describe('PingCommand', () => {
  const makeCommand = (): PingCommand => new PingCommand(new EmbedFactory());

  it('define o comando /ping', () => {
    const command = makeCommand();
    expect(command.definition.name).toBe('ping');
    expect(command.definition.description.length).toBeGreaterThan(0);
  });

  it('responde com embed contendo a latência do gateway', async () => {
    const command = makeCommand();
    const reply = jest.fn().mockResolvedValue(undefined);
    const interaction = {
      client: { ws: { ping: 42 } },
      reply,
    } as unknown as ChatInputCommandInteraction;
    await command.execute(interaction);
    expect(reply).toHaveBeenCalledTimes(1);
    const arg = reply.mock.calls[0][0] as {
      embeds: Array<{ toJSON: () => { description?: string } }>;
    };
    expect(arg.embeds).toHaveLength(1);
    expect(arg.embeds[0].toJSON().description).toContain('42');
  });
});
