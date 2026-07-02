import pino from 'pino';
import { Client, Interaction } from 'discord.js';
import { LoggerService } from '../logger/logger.service';
import { CommandRegistryService } from './command-registry.service';
import { InteractionHandlerService } from './interaction-handler.service';
import { SlashCommand } from './commands/slash-command.interface';

describe('InteractionHandlerService', () => {
  let lines: string[];
  let logger: LoggerService;

  const makeHandler = (commands: SlashCommand[]): InteractionHandlerService =>
    new InteractionHandlerService(
      { on: jest.fn() } as unknown as Client,
      new CommandRegistryService(commands),
      logger,
    );

  const makeInteraction = (
    overrides: Record<string, unknown> = {},
  ): { reply: jest.Mock; interaction: Interaction } => {
    const reply = jest.fn().mockResolvedValue(undefined);
    const interaction = {
      isChatInputCommand: () => true,
      commandName: 'ping',
      user: { id: 'u1' },
      guildId: 'g1',
      deferred: false,
      replied: false,
      reply,
      followUp: jest.fn().mockResolvedValue(undefined),
      ...overrides,
    } as unknown as Interaction;
    return { reply, interaction };
  };

  beforeEach(() => {
    lines = [];
    const stream: pino.DestinationStream = {
      write: (msg: string) => {
        lines.push(msg);
      },
    };
    logger = new LoggerService(pino({ level: 'debug' }, stream));
  });

  it('roteia a interação para o comando correto', async () => {
    const execute = jest.fn().mockResolvedValue(undefined);
    const command: SlashCommand = {
      definition: { name: 'ping', description: 'x' },
      execute,
    };
    const { interaction } = makeInteraction();
    await makeHandler([command]).handle(interaction);
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('atribui correlationId ao log da interação', async () => {
    const command: SlashCommand = {
      definition: { name: 'ping', description: 'x' },
      execute: jest.fn().mockResolvedValue(undefined),
    };
    const { interaction } = makeInteraction();
    await makeHandler([command]).handle(interaction);
    const entry = JSON.parse(lines[0]) as { correlationId?: string };
    expect(entry.correlationId).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it('loga aviso para comando desconhecido', async () => {
    const { interaction } = makeInteraction({ commandName: 'sumido' });
    await makeHandler([]).handle(interaction);
    expect(lines.some((l) => l.includes('Comando desconhecido'))).toBe(true);
  });

  it('responde erro efêmero quando o comando lança', async () => {
    const command: SlashCommand = {
      definition: { name: 'ping', description: 'x' },
      execute: jest.fn().mockRejectedValue(new Error('boom')),
    };
    const { reply, interaction } = makeInteraction();
    await makeHandler([command]).handle(interaction);
    expect(reply).toHaveBeenCalledTimes(1);
    expect(lines.some((l) => l.includes('boom'))).toBe(true);
  });

  it('ignora interações que não são chat input', async () => {
    const { reply, interaction } = makeInteraction({ isChatInputCommand: () => false });
    await makeHandler([]).handle(interaction);
    expect(reply).not.toHaveBeenCalled();
  });
});
