import { ChatInputCommandInteraction } from 'discord.js';
import { RiotAccountAlreadyLinkedError } from '../../account-linking/riot-account-already-linked.error';
import { RiotApiError } from '../../riot/riot-api.error';
import { RiotCircuitOpenError } from '../../riot/riot-circuit-breaker.service';
import { LoggerService } from '../../logger/logger.service';
import { EmbedFactory } from '../ui/embed-factory';
import { VincularCommand } from './vincular.command';

describe('VincularCommand', () => {
  let deferReplyMock: jest.Mock;
  let editReplyMock: jest.Mock;
  let getStringMock: jest.Mock;
  let errorMock: jest.Mock;

  const makeLogger = (): LoggerService => {
    errorMock = jest.fn();
    return { error: errorMock } as unknown as LoggerService;
  };

  const makeInteraction = (options: Record<string, string>, guildId: string | null = null): ChatInputCommandInteraction => {
    deferReplyMock = jest.fn().mockResolvedValue(undefined);
    editReplyMock = jest.fn().mockResolvedValue(undefined);
    getStringMock = jest.fn((name: string) => options[name]);
    return {
      user: { id: 'd1' },
      options: { getString: getStringMock },
      deferReply: deferReplyMock,
      editReply: editReplyMock,
      guildId,
    } as unknown as ChatInputCommandInteraction;
  };

  it('defere a resposta antes de chamar o linking service', async () => {
    const linkAccountMock = jest.fn().mockResolvedValue({ gameName: 'uPaiva', tagLine: 'Paiva', region: 'BR1' });
    const linking = { linkAccount: linkAccountMock };
    const command = new VincularCommand(linking as never, new EmbedFactory(), makeLogger());
    const interaction = makeInteraction({ nome: 'uPaiva', tag: 'Paiva', regiao: 'BR1' }, 'g1');

    await command.execute(interaction);

    expect(deferReplyMock).toHaveBeenCalled();
    expect(linkAccountMock).toHaveBeenCalledWith('d1', 'uPaiva', 'Paiva', 'BR1', 'g1');
    expect(editReplyMock).toHaveBeenCalledWith(expect.objectContaining({ embeds: expect.any(Array) }));
  });

  it('mostra mensagem amigavel quando a conta Riot nao e encontrada (404)', async () => {
    const linking = { linkAccount: jest.fn().mockRejectedValue(new RiotApiError('nao encontrado', 404)) };
    const command = new VincularCommand(linking as never, new EmbedFactory(), makeLogger());
    const interaction = makeInteraction({ nome: 'x', tag: 'y', regiao: 'BR1' });

    await command.execute(interaction);

    const call = editReplyMock.mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/não encontramos/i);
  });

  it('mostra mensagem amigavel quando o circuito Riot esta aberto', async () => {
    const linking = { linkAccount: jest.fn().mockRejectedValue(new RiotCircuitOpenError()) };
    const command = new VincularCommand(linking as never, new EmbedFactory(), makeLogger());
    const interaction = makeInteraction({ nome: 'x', tag: 'y', regiao: 'BR1' });

    await command.execute(interaction);

    const call = editReplyMock.mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/indisponível/i);
  });

  it('mostra mensagem amigavel quando a conta ja esta vinculada a outro usuario', async () => {
    const linking = { linkAccount: jest.fn().mockRejectedValue(new RiotAccountAlreadyLinkedError()) };
    const command = new VincularCommand(linking as never, new EmbedFactory(), makeLogger());
    const interaction = makeInteraction({ nome: 'x', tag: 'y', regiao: 'BR1' });

    await command.execute(interaction);

    const call = editReplyMock.mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/já está vinculada/i);
  });

  it('loga o erro real quando a falha nao e um dos casos conhecidos (ex.: chave da Riot invalida)', async () => {
    const originalError = new RiotApiError('Unknown apikey', 401);
    const linking = { linkAccount: jest.fn().mockRejectedValue(originalError) };
    const logger = makeLogger();
    const command = new VincularCommand(linking as never, new EmbedFactory(), logger);
    const interaction = makeInteraction({ nome: 'x', tag: 'y', regiao: 'BR1' });

    await command.execute(interaction);

    expect(errorMock).toHaveBeenCalledWith(
      'Falha ao vincular conta Riot',
      'VincularCommand',
      expect.objectContaining({ error: originalError.message }),
    );
    const call = editReplyMock.mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/algo deu errado/i);
  });
});
