import { ChatInputCommandInteraction } from 'discord.js';
import { PingCommand } from './ping.command';

describe('PingCommand', () => {
  it('define o comando /ping', () => {
    const command = new PingCommand();
    expect(command.definition.name).toBe('ping');
    expect(command.definition.description.length).toBeGreaterThan(0);
  });

  it('responde com a latência do gateway', async () => {
    const command = new PingCommand();
    const reply = jest.fn().mockResolvedValue(undefined);
    const interaction = {
      client: { ws: { ping: 42 } },
      reply,
    } as unknown as ChatInputCommandInteraction;
    await command.execute(interaction);
    expect(reply).toHaveBeenCalledTimes(1);
    const arg = reply.mock.calls[0][0] as string;
    expect(String(arg)).toContain('42');
  });
});
