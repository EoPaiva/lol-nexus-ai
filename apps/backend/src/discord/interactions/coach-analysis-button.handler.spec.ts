import { ButtonInteraction } from 'discord.js';
import { CoachAnalysisButtonHandler } from './coach-analysis-button.handler';
import { AiCoachService } from '../../ai-coach/ai-coach.service';
import { LoggerService } from '../../logger/logger.service';
import { EmbedFactory } from '../ui/embed-factory';
import { buildCoachAnalysisCustomId } from '../coach-analysis-button.util';
import type { CoachAnalysisDto } from '../../ai-coach/coach-analysis.dto';

describe('CoachAnalysisButtonHandler', () => {
  let aiCoach: { analyzeMatch: jest.Mock };
  let embeds: { coachAnalysis: jest.Mock };
  let logger: { warn: jest.Mock };
  let handler: CoachAnalysisButtonHandler;

  const analysis: CoachAnalysisDto = {
    matchId: 'BR1_123',
    summary: 'Boa partida',
    mistakes: [],
    strengths: [],
    nextSteps: [],
    promptVersion: 'v1',
  };

  beforeEach(() => {
    aiCoach = { analyzeMatch: jest.fn().mockResolvedValue(analysis) };
    embeds = { coachAnalysis: jest.fn().mockReturnValue({ embed: true }) };
    logger = { warn: jest.fn() };

    handler = new CoachAnalysisButtonHandler(
      aiCoach as unknown as AiCoachService,
      embeds as unknown as EmbedFactory,
      logger as unknown as LoggerService,
    );
  });

  function makeInteraction(customId: string): {
    interaction: { customId: string; deferReply: jest.Mock; editReply: jest.Mock };
  } {
    const interaction = {
      customId,
      deferReply: jest.fn().mockResolvedValue(undefined),
      editReply: jest.fn().mockResolvedValue(undefined),
    };
    return { interaction };
  }

  it('deferReply, chama analyzeMatch com matchId/riotAccountId corretos, e edita com o embed da análise', async () => {
    const customId = buildCoachAnalysisCustomId('BR1_123', 'account-1');
    const { interaction } = makeInteraction(customId);

    await handler.handle(interaction as unknown as ButtonInteraction);

    expect(interaction.deferReply).toHaveBeenCalledTimes(1);
    expect(aiCoach.analyzeMatch).toHaveBeenCalledWith('BR1_123', 'account-1');
    expect(embeds.coachAnalysis).toHaveBeenCalledWith(analysis);
    expect(interaction.editReply).toHaveBeenCalledWith({ embeds: [{ embed: true }] });
  });

  it('não faz nada (nem defer) se o customId não pertence a este botão', async () => {
    const { interaction } = makeInteraction('outro-botao:x:y');

    await handler.handle(interaction as unknown as ButtonInteraction);

    expect(interaction.deferReply).not.toHaveBeenCalled();
    expect(aiCoach.analyzeMatch).not.toHaveBeenCalled();
  });

  it('se analyzeMatch rejeitar, loga warning e edita com mensagem de erro (não lança)', async () => {
    aiCoach.analyzeMatch.mockRejectedValue(new Error('Gemini timeout'));
    const customId = buildCoachAnalysisCustomId('BR1_999', 'account-2');
    const { interaction } = makeInteraction(customId);

    await expect(handler.handle(interaction as unknown as ButtonInteraction)).resolves.toBeUndefined();

    expect(logger.warn).toHaveBeenCalledWith(
      'Falha ao gerar análise de IA sob demanda',
      'CoachAnalysisButtonHandler',
      expect.objectContaining({ matchId: 'BR1_999', riotAccountId: 'account-2', error: 'Gemini timeout' }),
    );
    expect(interaction.editReply).toHaveBeenCalledWith({
      content: '⚠️ Não foi possível gerar a análise de IA agora. Tente novamente mais tarde.',
    });
  });
});
