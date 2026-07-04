import { EmbedFactory, EmbedTone } from './embed-factory';
import type { PostGameReportDto } from '../../post-game-report/post-game-report.dto';
import type { ComparisonResult } from '../../statistics/historical-comparison.service';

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
    it('usa EmbedTone.Success quando win é true', () => {
      const dto: PostGameReportDto = {
        matchId: '123',
        win: true,
        championName: 'Ahri',
        kills: 5,
        deaths: 2,
        assists: 10,
        kda: 7.5,
        csPerMin: 8.2,
        goldPerMin: 450,
        visionScore: 25,
        killParticipation: 0.75,
        comparison: null,
      };

      const embed = factory.postGameReport(dto);
      const json = embed.toJSON();

      expect(json.color).toBe(EmbedTone.Success);
      expect(json.title).toBe('🏆 Vitória');
      expect(json.description).toBe('Ahri');
    });

    it('usa EmbedTone.Error quando win é false', () => {
      const dto: PostGameReportDto = {
        matchId: '456',
        win: false,
        championName: 'Lux',
        kills: 2,
        deaths: 5,
        assists: 3,
        kda: 1.0,
        csPerMin: 5.2,
        goldPerMin: 350,
        visionScore: 12,
        killParticipation: 0.4,
        comparison: null,
      };

      const embed = factory.postGameReport(dto);
      const json = embed.toJSON();

      expect(json.color).toBe(EmbedTone.Error);
      expect(json.title).toBe('💀 Derrota');
      expect(json.description).toBe('Lux');
    });

    it('formata campos KDA, CS/min, Gold/min, Vision e KP corretamente', () => {
      const dto: PostGameReportDto = {
        matchId: '789',
        win: true,
        championName: 'Yasuo',
        kills: 5,
        deaths: 2,
        assists: 10,
        kda: 7.5,
        csPerMin: 8.2,
        goldPerMin: 450.75,
        visionScore: 25,
        killParticipation: 0.75,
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
    });

    it('mostra mensagem "primeira partida" quando comparison é null', () => {
      const dto: PostGameReportDto = {
        matchId: '999',
        win: true,
        championName: 'Ahri',
        kills: 5,
        deaths: 2,
        assists: 10,
        kda: 7.5,
        csPerMin: 8.2,
        goldPerMin: 450,
        visionScore: 25,
        killParticipation: 0.75,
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
        kills: 5,
        deaths: 2,
        assists: 10,
        kda: 7.5,
        csPerMin: 8.2,
        goldPerMin: 450,
        visionScore: 25,
        killParticipation: 0.75,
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
        kills: 2,
        deaths: 5,
        assists: 3,
        kda: 5.0,
        csPerMin: 8.3,
        goldPerMin: 500,
        visionScore: 15,
        killParticipation: 0.4,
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
});
