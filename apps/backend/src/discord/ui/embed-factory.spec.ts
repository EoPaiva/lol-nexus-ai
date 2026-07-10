import { EmbedFactory, EmbedTone } from './embed-factory';
import type { PostGameReportDto } from '../../post-game-report/post-game-report.dto';
import type { ComparisonResult } from '../../statistics/historical-comparison.service';
import type { CoachAnalysisDto } from '../../ai-coach/coach-analysis.dto';

describe('EmbedFactory', () => {
  const factory = new EmbedFactory();

  it('cria embed base com cor da marca, footer e timestamp', () => {
    const json = factory.base().toJSON();
    expect(json.color).toBe(EmbedTone.Brand);
    expect(json.footer?.text).toBe('LoL Nexus AI');
    expect(json.timestamp).toBeDefined();
  });

  it('aplica o tom informado', () => {
    expect(factory.base(EmbedTone.Error).toJSON().color).toBe(EmbedTone.Error);
  });

  it('success/error/info definem título, descrição e tom', () => {
    const json = factory.success('Deu certo', 'Detalhes').toJSON();
    expect(json.title).toBe('Deu certo');
    expect(json.description).toBe('Detalhes');
    expect(json.color).toBe(EmbedTone.Success);
    expect(factory.error('Falhou').toJSON().color).toBe(EmbedTone.Error);
    expect(factory.info('Info').toJSON().color).toBe(EmbedTone.Info);
  });

  describe('postGameReport', () => {
    it('usa EmbedTone.Success quando win é true e mostra o icone/nome do invocador no author', () => {
      const dto: PostGameReportDto = {
        matchId: '123',
        win: true,
        championName: 'Ahri',
        summonerName: 'uPaiva#BR1',
        profileIconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.13.1/img/profileicon/588.png',
        kills: 5,
        deaths: 2,
        assists: 10,
        kda: 7.5,
        csPerMin: 8.2,
        goldPerMin: 450,
        visionScore: 25,
        killParticipation: 0.75,
        largestKillingSpree: 4,
        comparison: null,
      };

      const embed = factory.postGameReport(dto);
      const json = embed.toJSON();

      expect(json.color).toBe(EmbedTone.Success);
      expect(json.title).toBe('🏆 Vitória');
      expect(json.description).toBe('Ahri');
      expect(json.author).toEqual({
        name: 'uPaiva#BR1',
        icon_url: 'https://ddragon.leagueoflegends.com/cdn/14.13.1/img/profileicon/588.png',
      });
    });

    it('usa EmbedTone.Error quando win é false', () => {
      const dto: PostGameReportDto = {
        matchId: '456',
        win: false,
        championName: 'Lux',
        summonerName: 'uPaiva#BR1',
        profileIconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.13.1/img/profileicon/588.png',
        kills: 2,
        deaths: 5,
        assists: 3,
        kda: 1.0,
        csPerMin: 5.2,
        goldPerMin: 350,
        visionScore: 12,
        killParticipation: 0.4,
        largestKillingSpree: 1,
        comparison: null,
      };

      const embed = factory.postGameReport(dto);
      const json = embed.toJSON();

      expect(json.color).toBe(EmbedTone.Error);
      expect(json.title).toBe('💀 Derrota');
      expect(json.description).toBe('Lux');
    });

    it('formata campos KDA, CS/min, Gold/min, Vision, KP e Kill Streak Máximo corretamente', () => {
      const dto: PostGameReportDto = {
        matchId: '789',
        win: true,
        championName: 'Yasuo',
        summonerName: 'uPaiva#BR1',
        profileIconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.13.1/img/profileicon/588.png',
        kills: 5,
        deaths: 2,
        assists: 10,
        kda: 7.5,
        csPerMin: 8.2,
        goldPerMin: 450.75,
        visionScore: 25,
        killParticipation: 0.75,
        largestKillingSpree: 6,
        comparison: null,
      };

      const embed = factory.postGameReport(dto);
      const json = embed.toJSON();
      const fields = json.fields || [];

      expect(fields).toContainEqual({
        name: '⚔ KDA',
        value: '5/2/10 (7.50)',
        inline: true,
      });
      expect(fields).toContainEqual({
        name: '🌾 CS/min',
        value: '8.2',
        inline: true,
      });
      expect(fields).toContainEqual({
        name: '💰 Gold/min',
        value: '451',
        inline: true,
      });
      expect(fields).toContainEqual({
        name: '👁 Vision',
        value: '25',
        inline: true,
      });
      expect(fields).toContainEqual({
        name: '🎯 KP',
        value: '75%',
        inline: true,
      });
      expect(fields).toContainEqual({
        name: '🔥 Kill Streak Máximo',
        value: '6',
        inline: true,
      });
    });

    it('mostra mensagem "primeira partida" quando comparison é null', () => {
      const dto: PostGameReportDto = {
        matchId: '999',
        win: true,
        championName: 'Ahri',
        summonerName: 'uPaiva#BR1',
        profileIconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.13.1/img/profileicon/588.png',
        kills: 5,
        deaths: 2,
        assists: 10,
        kda: 7.5,
        csPerMin: 8.2,
        goldPerMin: 450,
        visionScore: 25,
        killParticipation: 0.75,
        largestKillingSpree: 3,
        comparison: null,
      };

      const embed = factory.postGameReport(dto);
      const json = embed.toJSON();
      const fields = json.fields || [];

      const comparisonField = fields.find(f => f.name === '📉 Comparação histórica');
      expect(comparisonField).toBeDefined();
      expect(comparisonField?.value).toBe(
        'Primeira partida registrada — ainda sem histórico para comparar.'
      );
    });

    it('formata comparação com seta up quando trend é up', () => {
      const comparison: ComparisonResult = {
        sampleSize: 5,
        kda: { average: 5.0, trend: 'up' },
        csPerMin: { average: 7.0, trend: 'down' },
        goldPerMin: { average: 400, trend: 'stable' },
        visionScore: { average: 20, trend: 'up' },
      };

      const dto: PostGameReportDto = {
        matchId: '111',
        win: true,
        championName: 'Ahri',
        summonerName: 'uPaiva#BR1',
        profileIconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.13.1/img/profileicon/588.png',
        kills: 5,
        deaths: 2,
        assists: 10,
        kda: 7.5,
        csPerMin: 8.2,
        goldPerMin: 450,
        visionScore: 25,
        killParticipation: 0.75,
        largestKillingSpree: 3,
        comparison,
      };

      const embed = factory.postGameReport(dto);
      const json = embed.toJSON();
      const fields = json.fields || [];

      const comparisonField = fields.find(f => f.name === '📉 Comparação histórica');
      expect(comparisonField).toBeDefined();

      const value = comparisonField?.value || '';
      expect(value).toContain('KDA: 7.50 ↑ (média: 5.00)');
      expect(value).toContain('CS/min: 8.20 ↓ (média: 7.00)');
      expect(value).toContain('Gold/min: 450 → (média: 400)');
      expect(value).toContain('Vision: 25.00 ↑ (média: 20.00)');
    });

    it('formata comparação com todas as setas corretas (down, stable, up)', () => {
      const comparison: ComparisonResult = {
        sampleSize: 3,
        kda: { average: 8.0, trend: 'down' },
        csPerMin: { average: 8.5, trend: 'stable' },
        goldPerMin: { average: 420, trend: 'up' },
        visionScore: { average: 22, trend: 'down' },
      };

      const dto: PostGameReportDto = {
        matchId: '222',
        win: false,
        championName: 'Lux',
        summonerName: 'uPaiva#BR1',
        profileIconUrl: 'https://ddragon.leagueoflegends.com/cdn/14.13.1/img/profileicon/588.png',
        kills: 2,
        deaths: 5,
        assists: 3,
        kda: 5.0,
        csPerMin: 8.3,
        goldPerMin: 500,
        visionScore: 15,
        killParticipation: 0.4,
        largestKillingSpree: 2,
        comparison,
      };

      const embed = factory.postGameReport(dto);
      const json = embed.toJSON();
      const fields = json.fields || [];

      const comparisonField = fields.find(f => f.name === '📉 Comparação histórica');
      expect(comparisonField).toBeDefined();

      const value = comparisonField?.value || '';
      expect(value).toContain('KDA: 5.00 ↓ (média: 8.00)');
      expect(value).toContain('CS/min: 8.30 → (média: 8.50)');
      expect(value).toContain('Gold/min: 500 ↑ (média: 420)');
      expect(value).toContain('Vision: 15.00 ↓ (média: 22.00)');
    });
  });

  describe('coachAnalysisButtonRow', () => {
    it('cria um ActionRow com um botão cujo customId codifica matchId e riotAccountId', () => {
      const row = factory.coachAnalysisButtonRow('BR1_123', 'account-1');
      const json = row.toJSON();

      expect(json.components).toHaveLength(1);
      const button = json.components[0] as { custom_id: string; label: string; style: number };
      expect(button.custom_id).toBe('coach-analysis:BR1_123:account-1');
      expect(button.label).toBe('🧠 Análise do Coach IA');
    });

    it('gera customIds diferentes para partidas/contas diferentes', () => {
      const rowA = factory.coachAnalysisButtonRow('BR1_1', 'account-a').toJSON();
      const rowB = factory.coachAnalysisButtonRow('BR1_2', 'account-b').toJSON();

      const buttonA = rowA.components[0] as { custom_id: string };
      const buttonB = rowB.components[0] as { custom_id: string };
      expect(buttonA.custom_id).not.toBe(buttonB.custom_id);
    });
  });

  describe('coachAnalysis', () => {
    it('cria embed com tom Info, título e descrição corretos', () => {
      const dto: CoachAnalysisDto = {
        matchId: 'match-1',
        summary: 'Partida bem jogada no geral',
        mistakes: ['Muito agressivo no mid'],
        strengths: ['Bom farm'],
        nextSteps: ['Focar em vision'],
        promptVersion: 'v1',
      };

      const embed = factory.coachAnalysis(dto);
      const json = embed.toJSON();

      expect(json.color).toBe(EmbedTone.Info);
      expect(json.title).toBe('🧠 Análise do Coach IA');
      expect(json.description).toBe('Partida bem jogada no geral');
    });

    it('formata erros, acertos e próximos passos como listas com bullet points', () => {
      const dto: CoachAnalysisDto = {
        matchId: 'match-1',
        summary: 'Análise completa',
        mistakes: ['Erro 1', 'Erro 2', 'Erro 3'],
        strengths: ['Acerto 1', 'Acerto 2'],
        nextSteps: ['Passo 1', 'Passo 2', 'Passo 3', 'Passo 4'],
        promptVersion: 'v1',
      };

      const embed = factory.coachAnalysis(dto);
      const json = embed.toJSON();
      const fields = json.fields || [];

      const mistakesField = fields.find((f) => f.name === '❌ Erros');
      expect(mistakesField).toBeDefined();
      expect(mistakesField?.value).toBe('• Erro 1\n• Erro 2\n• Erro 3');

      const strengthsField = fields.find((f) => f.name === '✅ Acertos');
      expect(strengthsField).toBeDefined();
      expect(strengthsField?.value).toBe('• Acerto 1\n• Acerto 2');

      const nextStepsField = fields.find((f) => f.name === '➡ Próximos passos');
      expect(nextStepsField).toBeDefined();
      expect(nextStepsField?.value).toBe(
        '• Passo 1\n• Passo 2\n• Passo 3\n• Passo 4'
      );
    });

    it('usa "Nenhum destaque desta vez." quando arrays estão vazios', () => {
      const dto: CoachAnalysisDto = {
        matchId: 'match-1',
        summary: 'Análise sem destaques',
        mistakes: [],
        strengths: [],
        nextSteps: [],
        promptVersion: 'v1',
      };

      const embed = factory.coachAnalysis(dto);
      const json = embed.toJSON();
      const fields = json.fields || [];

      const mistakesField = fields.find((f) => f.name === '❌ Erros');
      expect(mistakesField?.value).toBe('Nenhum destaque desta vez.');

      const strengthsField = fields.find((f) => f.name === '✅ Acertos');
      expect(strengthsField?.value).toBe('Nenhum destaque desta vez.');

      const nextStepsField = fields.find((f) => f.name === '➡ Próximos passos');
      expect(nextStepsField?.value).toBe('Nenhum destaque desta vez.');
    });

    it('formata corretamente com alguns arrays vazios e outros preenchidos', () => {
      const dto: CoachAnalysisDto = {
        matchId: 'match-1',
        summary: 'Análise parcial',
        mistakes: [],
        strengths: ['Muito bom', 'Excelente'],
        nextSteps: [],
        promptVersion: 'v1',
      };

      const embed = factory.coachAnalysis(dto);
      const json = embed.toJSON();
      const fields = json.fields || [];

      const mistakesField = fields.find((f) => f.name === '❌ Erros');
      expect(mistakesField?.value).toBe('Nenhum destaque desta vez.');

      const strengthsField = fields.find((f) => f.name === '✅ Acertos');
      expect(strengthsField?.value).toBe('• Muito bom\n• Excelente');

      const nextStepsField = fields.find((f) => f.name === '➡ Próximos passos');
      expect(nextStepsField?.value).toBe('Nenhum destaque desta vez.');
    });
  });
});
