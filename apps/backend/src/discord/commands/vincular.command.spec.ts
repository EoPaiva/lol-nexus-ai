import { ChatInputCommandInteraction } from 'discord.js';
import { RiotAccountAlreadyLinkedError } from '../../account-linking/riot-account-already-linked.error';
import { RiotApiError } from '../../riot/riot-api.error';
import { RiotCircuitOpenError } from '../../riot/riot-circuit-breaker.service';
import { EmbedFactory } from '../ui/embed-factory';
import { VincularCommand } from './vincular.command';

describe('VincularCommand', () => {
  let deferReplyMock: jest.Mock;
  let editReplyMock: jest.Mock;
  let getStringMock: jest.Mock;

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
    const command = new VincularCommand(linking as never, new EmbedFactory());
    const interaction = makeInteraction({ nome: 'uPaiva', tag: 'Paiva', regiao: 'BR1' }, 'g1');

    await command.execute(interaction);

    expect(deferReplyMock).toHaveBeenCalled();
    expect(linkAccountMock).toHaveBeenCalledWith('d1', 'uPaiva', 'Paiva', 'BR1', 'g1');
    expect(editReplyMock).toHaveBeenCalledWith(expect.objectContaining({ embeds: expect.any(Array) }));
  });

  it('mostra mensagem amigavel quando a conta Riot nao e encontrada (404)', async () => {
    const linking = { linkAccount: jest.fn().mockRejectedValue(new RiotApiError('nao encontrado', 404)) };
    const command = new VincularCommand(linking as never, new EmbedFactory());
    const interaction = makeInteraction({ nome: 'x', tag: 'y', regiao: 'BR1' });

    await command.execute(interaction);

    const call = editReplyMock.mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/não encontramos/i);
  });

  it('mostra mensagem amigavel quando o circuito Riot esta aberto', async () => {
    const linking = { linkAccount: jest.fn().mockRejectedValue(new RiotCircuitOpenError()) };
    const command = new VincularCommand(linking as never, new EmbedFactory());
    const interaction = makeInteraction({ nome: 'x', tag: 'y', regiao: 'BR1' });

    await command.execute(interaction);

    const call = editReplyMock.mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/indisponível/i);
  });

  it('mostra mensagem amigavel quando a conta ja esta vinculada a outro usuario', async () => {
    const linking = { linkAccount: jest.fn().mockRejectedValue(new RiotAccountAlreadyLinkedError()) };
    const command = new VincularCommand(linking as never, new EmbedFactory());
    const interaction = makeInteraction({ nome: 'x', tag: 'y', regiao: 'BR1' });

    await command.execute(interaction);

    const call = editReplyMock.mock.calls[0][0];
    expect(call.embeds[0].data.description).toMatch(/já está vinculada/i);
  });
});
