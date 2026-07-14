import { Region, type RiotAccount } from '@prisma/client';
import { EmbedFactory, EmbedTone } from './embed-factory';
import type { PostGameReportDto } from '../../post-game-report/post-game-report.dto';
import type { ComparisonResult } from '../../statistics/historical-comparison.service';
import type { CoachAnalysisDto } from '../../ai-coach/coach-analysis.dto';
import type { DimensionProfile, PlayerProfileDto } from '../../profile/profile-engine';
import type { PerformanceTrend } from '../../profile/trend-engine';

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

  describe('playerProfile', () => {
    const riotAccount: RiotAccount = {
      id: 'acc-1',
      userId: 'user-1',
      puuid: 'puuid-1',
      gameName: 'uPaiva',
      tagLine: 'Paiva',
      region: Region.BR1,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      deletedAt: null,
    };

    const makeDimension = (overrides: Partial<DimensionProfile> = {}): DimensionProfile => ({
      label: 'Global',
      matchesPlayed: 20,
      winratePct: 55,
      avgKda: 3.2,
      avgCsPerMin: 6.5,
      avgGoldPerMin: 380,
      avgVisionScore: 22,
      estimatedMmr: 1450,
      consistency: { hasEnoughData: true, index: 72 },
      trend: { classification: 'estavel', delta: 1.2 },
      ...overrides,
    });

    it('mostra apenas o campo de dados insuficientes quando hasEnoughData é false', () => {
      const profile: PlayerProfileDto = { hasEnoughData: false, global: null, byChampion: [], byLane: [], byQueue: [] };

      const embed = factory.playerProfile(riotAccount, profile);
      const json = embed.toJSON();
      const fields = json.fields || [];

      expect(json.color).toBe(EmbedTone.Info);
      expect(json.title).toBe('📊 Perfil');
      expect(json.description).toBe('uPaiva#Paiva (BR1)');
      expect(fields).toHaveLength(1);
      expect(fields[0].name).toBe('Dados insuficientes');
      expect(fields[0].value).toBe(
        'Jogue mais partidas para desbloquear seu perfil completo (mínimo 5 partidas rastreadas).',
      );
      expect(fields.find((f) => f.name === '🏆 MMR Estimada')).toBeUndefined();
      expect(fields.find((f) => f.name === '📈 Winrate')).toBeUndefined();
      expect(fields.find((f) => f.name === '🎯 Consistência')).toBeUndefined();
      expect(fields.find((f) => f.name === '📊 Tendência')).toBeUndefined();
    });

    it('mostra global.global === null tambem como dados insuficientes mesmo com hasEnoughData true', () => {
      const profile: PlayerProfileDto = { hasEnoughData: true, global: null, byChampion: [], byLane: [], byQueue: [] };

      const embed = factory.playerProfile(riotAccount, profile);
      const fields = embed.toJSON().fields || [];

      expect(fields).toHaveLength(1);
      expect(fields[0].name).toBe('Dados insuficientes');
    });

    it('mostra MMR (com disclaimer), winrate, consistência e tendência quando o perfil está completo', () => {
      const global = makeDimension({
        estimatedMmr: 1487.6,
        winratePct: 62.3,
        matchesPlayed: 34,
        consistency: { hasEnoughData: true, index: 78.4 },
        trend: { classification: 'subindo', delta: 6 },
      });
      const profile: PlayerProfileDto = { hasEnoughData: true, global, byChampion: [], byLane: [], byQueue: [] };

      const embed = factory.playerProfile(riotAccount, profile);
      const fields = embed.toJSON().fields || [];

      const mmrField = fields.find((f) => f.name === '🏆 MMR Estimada');
      expect(mmrField?.value).toBe('1488 _(estimativa interna, não é a MMR oficial da Riot)_');

      const winrateField = fields.find((f) => f.name === '📈 Winrate');
      expect(winrateField?.value).toBe('62% (34 partidas)');
      expect(winrateField?.inline).toBe(true);

      const consistencyField = fields.find((f) => f.name === '🎯 Consistência');
      expect(consistencyField?.value).toBe('78/100');
      expect(consistencyField?.inline).toBe(true);

      const trendField = fields.find((f) => f.name === '📊 Tendência');
      expect(trendField?.value).toBe('📈 Subindo');
      expect(trendField?.inline).toBe(true);
    });

    it('mostra "Dados insuficientes" na consistência quando o índice não tem amostra suficiente', () => {
      const global = makeDimension({ consistency: { hasEnoughData: false, index: null } });
      const profile: PlayerProfileDto = { hasEnoughData: true, global, byChampion: [], byLane: [], byQueue: [] };

      const embed = factory.playerProfile(riotAccount, profile);
      const fields = embed.toJSON().fields || [];

      const consistencyField = fields.find((f) => f.name === '🎯 Consistência');
      expect(consistencyField?.value).toBe('Dados insuficientes');
      expect(fields.find((f) => f.name === '🏆 MMR Estimada')).toBeDefined();
    });

    it.each<[PerformanceTrend, string]>([
      ['subindo', '📈 Subindo'],
      ['caindo', '📉 Caindo'],
      ['estavel', '➡️ Estável'],
      ['oscilando', '〰️ Oscilando'],
      ['dados_insuficientes', 'Dados insuficientes'],
    ])('traduz a tendência "%s" para "%s"', (classification, expected) => {
      const global = makeDimension({ trend: { classification, delta: 0 } });
      const profile: PlayerProfileDto = { hasEnoughData: true, global, byChampion: [], byLane: [], byQueue: [] };

      const embed = factory.playerProfile(riotAccount, profile);
      const fields = embed.toJSON().fields || [];

      const trendField = fields.find((f) => f.name === '📊 Tendência');
      expect(trendField?.value).toBe(expected);
    });

    it('lista apenas os 3 primeiros campeões e lanes quando há mais de 3 entradas', () => {
      const byChampion = [1, 2, 3, 4, 5].map((n) =>
        makeDimension({ label: `Campeao${n}`, matchesPlayed: 50 - n, winratePct: 50 }),
      );
      const byLane = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'].map((lane, i) =>
        makeDimension({ label: lane, matchesPlayed: 40 - i, winratePct: 50 }),
      );
      const profile: PlayerProfileDto = { hasEnoughData: true, global: makeDimension(), byChampion, byLane, byQueue: [] };

      const embed = factory.playerProfile(riotAccount, profile);
      const fields = embed.toJSON().fields || [];

      const champField = fields.find((f) => f.name === '🧙 Top Campeões');
      expect(champField?.value).toContain('Campeao1');
      expect(champField?.value).toContain('Campeao2');
      expect(champField?.value).toContain('Campeao3');
      expect(champField?.value).not.toContain('Campeao4');
      expect(champField?.value).not.toContain('Campeao5');

      const laneField = fields.find((f) => f.name === '🛣 Top Lanes');
      expect(laneField?.value).toContain('TOP');
      expect(laneField?.value).toContain('JUNGLE');
      expect(laneField?.value).toContain('MIDDLE');
      expect(laneField?.value).not.toContain('BOTTOM');
      expect(laneField?.value).not.toContain('UTILITY');
    });

    it('formata cada entrada de campeão/lane com winrate e numero de partidas', () => {
      const byChampion = [makeDimension({ label: 'Ahri', matchesPlayed: 12, winratePct: 66.6 })];
      const profile: PlayerProfileDto = {
        hasEnoughData: true,
        global: makeDimension(),
        byChampion,
        byLane: [],
        byQueue: [],
      };

      const embed = factory.playerProfile(riotAccount, profile);
      const fields = embed.toJSON().fields || [];

      const champField = fields.find((f) => f.name === '🧙 Top Campeões');
      expect(champField?.value).toBe('Ahri: 67% WR (12j)');
    });

    it('não adiciona os campos de campeões/lanes quando os arrays estão vazios', () => {
      const profile: PlayerProfileDto = {
        hasEnoughData: true,
        global: makeDimension(),
        byChampion: [],
        byLane: [],
        byQueue: [],
      };

      const embed = factory.playerProfile(riotAccount, profile);
      const fields = embed.toJSON().fields || [];

      expect(fields.find((f) => f.name === '🧙 Top Campeões')).toBeUndefined();
      expect(fields.find((f) => f.name === '🛣 Top Lanes')).toBeUndefined();
    });
  });
});
