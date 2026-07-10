import pino from 'pino';
import { Client, Interaction } from 'discord.js';
import { LoggerService } from '../logger/logger.service';
import { CommandRegistryService } from './command-registry.service';
import { InteractionHandlerService } from './interaction-handler.service';
import { SlashCommand } from './commands/slash-command.interface';
import { CoachAnalysisButtonHandler } from './interactions/coach-analysis-button.handler';

describe('InteractionHandlerService', () => {
  let lines: string[];
  let logger: LoggerService;
  let coachAnalysisButtonHandler: { handle: jest.Mock };

  const makeHandler = (commands: SlashCommand[]): InteractionHandlerService =>
    new InteractionHandlerService(
      { on: jest.fn() } as unknown as Client,
      new CommandRegistryService(commands),
      logger,
      coachAnalysisButtonHandler as unknown as CoachAnalysisButtonHandler,
    );

  const makeInteraction = (
    overrides: Record<string, unknown> = {},
  ): { reply: jest.Mock; interaction: Interaction } => {
    const reply = jest.fn().mockResolvedValue(undefined);
    const interaction = {
      isChatInputCommand: () => true,
      isButton: () => false,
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

  const makeButtonInteraction = (customId: string): Interaction =>
    ({
      isChatInputCommand: () => false,
      isButton: () => true,
      customId,
    }) as unknown as Interaction;

  beforeEach(() => {
    lines = [];
    const stream: pino.DestinationStream = {
      write: (msg: string) => {
        lines.push(msg);
      },
    };
    logger = new LoggerService(pino({ level: 'debug' }, stream));
    coachAnalysisButtonHandler = { handle: jest.fn().mockResolvedValue(undefined) };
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

  it('ignora interações que não são chat input nem botão', async () => {
    const { reply, interaction } = makeInteraction({ isChatInputCommand: () => false });
    await makeHandler([]).handle(interaction);
    expect(reply).not.toHaveBeenCalled();
    expect(coachAnalysisButtonHandler.handle).not.toHaveBeenCalled();
  });

  it('roteia interação de botão para o CoachAnalysisButtonHandler', async () => {
    const interaction = makeButtonInteraction('coach-analysis:BR1_1:acc-1');
    await makeHandler([]).handle(interaction);
    expect(coachAnalysisButtonHandler.handle).toHaveBeenCalledWith(interaction);
  });

  it('não propaga exceção se o CoachAnalysisButtonHandler lançar (loga e segue)', async () => {
    coachAnalysisButtonHandler.handle.mockRejectedValue(new Error('falha inesperada'));
    const interaction = makeButtonInteraction('coach-analysis:BR1_1:acc-1');
    await expect(makeHandler([]).handle(interaction)).resolves.toBeUndefined();
    expect(lines.some((l) => l.includes('Erro ao processar botão'))).toBe(true);
  });
});
