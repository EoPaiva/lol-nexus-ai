import { buildPlayerProfile, MIN_MATCHES_FOR_PROFILE } from './profile-engine';
import type { MatchHistoryEntry } from './profile.types';

describe('ProfileEngine', () => {
  let matchCounter = 0;

  beforeEach(() => {
    matchCounter = 0;
  });

  const createMatch = (overrides: Partial<MatchHistoryEntry> = {}): MatchHistoryEntry => {
    matchCounter += 1;
    return {
      matchId: `match-${matchCounter}`,
      queueId: 420,
      gameDuration: 1800,
      gameCreation: new Date(2026, 0, matchCounter),
      championId: 1,
      championName: 'Ahri',
      lane: 'MIDDLE',
      win: true,
      kills: 6,
      deaths: 3,
      assists: 7,
      cs: 173,
      goldEarned: 11450,
      visionScore: 28,
      teamKills: 19,
      ...overrides,
    };
  };

  describe('Historico abaixo do minimo de partidas', () => {
    it('deve retornar hasEnoughData false e todas as dimensoes vazias com 4 partidas', () => {
      const entries: MatchHistoryEntry[] = Array.from(
        { length: MIN_MATCHES_FOR_PROFILE - 1 },
        () => createMatch(),
      );

      const result = buildPlayerProfile(entries);

      expect(result).toEqual({
        hasEnoughData: false,
        global: null,
        byChampion: [],
        byLane: [],
        byQueue: [],
      });
    });
  });

  describe('Historico homogeneo (mesmo campeao, lane e fila)', () => {
    it('deve produzir exatamente uma entrada em cada dimensao cobrindo todas as partidas', () => {
      const entries: MatchHistoryEntry[] = [
        createMatch({ kills: 4, deaths: 2, assists: 6, cs: 142, goldEarned: 9870, visionScore: 22 }),
        createMatch({ kills: 7, deaths: 1, assists: 5, cs: 201, goldEarned: 12430, visionScore: 31 }),
        createMatch({ kills: 2, deaths: 4, assists: 9, cs: 98, goldEarned: 8210, visionScore: 18 }),
        createMatch({ kills: 9, deaths: 3, assists: 3, cs: 175, goldEarned: 11640, visionScore: 27 }),
        createMatch({ kills: 5, deaths: 5, assists: 8, cs: 156, goldEarned: 9990, visionScore: 24 }),
        createMatch({ kills: 3, deaths: 2, assists: 4, cs: 187, goldEarned: 10870, visionScore: 33 }),
      ];

      const result = buildPlayerProfile(entries);

      expect(result.hasEnoughData).toBe(true);
      expect(result.global).not.toBeNull();
      expect(result.global?.matchesPlayed).toBe(6);

      expect(result.byChampion).toHaveLength(1);
      expect(result.byLane).toHaveLength(1);
      expect(result.byQueue).toHaveLength(1);

      expect(result.byChampion[0].matchesPlayed).toBe(6);
      expect(result.byLane[0].matchesPlayed).toBe(6);
      expect(result.byQueue[0].matchesPlayed).toBe(6);

      expect(result.byChampion[0].label).toBe('Ahri');
      expect(result.byLane[0].label).toBe('MIDDLE');
      expect(result.byQueue[0].label).toBe('Ranked Solo/Duo');
    });
  });

  describe('Campeao abaixo do minimo por dimensao (MIN_MATCHES_FOR_DIMENSION)', () => {
    it('deve excluir da byChampion um campeao jogado apenas 2 vezes, mas mante-lo contado no global', () => {
      const mainChampion: MatchHistoryEntry[] = [
        createMatch({ championId: 10, championName: 'Jinx', kills: 6, deaths: 2, assists: 5 }),
        createMatch({ championId: 10, championName: 'Jinx', kills: 8, deaths: 3, assists: 4 }),
        createMatch({ championId: 10, championName: 'Jinx', kills: 3, deaths: 4, assists: 9 }),
      ];
      const rareChampion: MatchHistoryEntry[] = [
        createMatch({ championId: 55, championName: 'Katarina', kills: 12, deaths: 1, assists: 2 }),
        createMatch({ championId: 55, championName: 'Katarina', kills: 9, deaths: 2, assists: 3 }),
      ];

      const entries = [...mainChampion, ...rareChampion];
      const result = buildPlayerProfile(entries);

      expect(result.hasEnoughData).toBe(true);
      expect(result.global?.matchesPlayed).toBe(5);

      expect(result.byChampion).toHaveLength(1);
      expect(result.byChampion[0].label).toBe('Jinx');
      expect(result.byChampion[0].matchesPlayed).toBe(3);
      expect(result.byChampion.some((d) => d.label === 'Katarina')).toBe(false);
    });
  });

  describe('Partidas ARAM/custom (lane vazia)', () => {
    it('deve excluir partidas com lane vazia da byLane, mas conta-las no global', () => {
      const laned: MatchHistoryEntry[] = [
        createMatch({ lane: 'JUNGLE', kills: 5, deaths: 3, assists: 10 }),
        createMatch({ lane: 'JUNGLE', kills: 7, deaths: 2, assists: 6 }),
        createMatch({ lane: 'JUNGLE', kills: 4, deaths: 5, assists: 8 }),
      ];
      // 4 partidas com lane vazia: acima do MIN_MATCHES_FOR_DIMENSION (3), para provar
      // que a exclusao acontece pelo filtro de lane === '', nao por falta de volume.
      const aram: MatchHistoryEntry[] = [
        createMatch({ lane: '', queueId: 450, kills: 11, deaths: 4, assists: 9 }),
        createMatch({ lane: '', queueId: 450, kills: 6, deaths: 6, assists: 12 }),
        createMatch({ lane: '', queueId: 450, kills: 9, deaths: 3, assists: 7 }),
        createMatch({ lane: '', queueId: 450, kills: 3, deaths: 7, assists: 5 }),
      ];

      const entries = [...laned, ...aram];
      const result = buildPlayerProfile(entries);

      expect(result.hasEnoughData).toBe(true);
      expect(result.global?.matchesPlayed).toBe(7);

      expect(result.byLane).toHaveLength(1);
      expect(result.byLane[0].label).toBe('JUNGLE');
      expect(result.byLane[0].matchesPlayed).toBe(3);
    });

    it('deve excluir partidas de Arena (lane="Invalid", valor real da Riot API) da byLane, mas conta-las no global', () => {
      // Regressao: descoberta via verificacao ao vivo da Task 10 contra dados reais.
      // A Riot API nao retorna lane='' para Arena (queueId 1750) como os fixtures
      // sinteticos da Task 7 assumiam -- retorna literalmente a string 'Invalid'.
      const laned: MatchHistoryEntry[] = [
        createMatch({ lane: 'MIDDLE', kills: 6, deaths: 2, assists: 5 }),
        createMatch({ lane: 'MIDDLE', kills: 4, deaths: 4, assists: 7 }),
        createMatch({ lane: 'MIDDLE', kills: 8, deaths: 1, assists: 3 }),
      ];
      const arena: MatchHistoryEntry[] = [
        createMatch({ lane: 'Invalid', queueId: 1750, kills: 10, deaths: 3, assists: 8 }),
        createMatch({ lane: 'Invalid', queueId: 1750, kills: 5, deaths: 6, assists: 9 }),
        createMatch({ lane: 'Invalid', queueId: 1750, kills: 7, deaths: 2, assists: 6 }),
        createMatch({ lane: 'Invalid', queueId: 1750, kills: 3, deaths: 8, assists: 4 }),
      ];

      const entries = [...laned, ...arena];
      const result = buildPlayerProfile(entries);

      expect(result.hasEnoughData).toBe(true);
      expect(result.global?.matchesPlayed).toBe(7);

      expect(result.byLane).toHaveLength(1);
      expect(result.byLane[0].label).toBe('MIDDLE');
      expect(result.byLane[0].matchesPlayed).toBe(3);
      expect(result.byLane.some((d) => d.label === 'Invalid')).toBe(false);
    });
  });

  describe('Multiplas filas — rotulos e ordenacao', () => {
    it('deve ordenar byQueue por matchesPlayed decrescente com rotulos corretos, mesmo quando a fila com menos partidas foi inserida primeiro', () => {
      const soloDuo: MatchHistoryEntry[] = [
        createMatch({ queueId: 420, kills: 4, deaths: 3, assists: 6 }),
        createMatch({ queueId: 420, kills: 6, deaths: 2, assists: 4 }),
        createMatch({ queueId: 420, kills: 2, deaths: 5, assists: 8 }),
      ];
      const flex: MatchHistoryEntry[] = [
        createMatch({ queueId: 440, kills: 8, deaths: 1, assists: 5 }),
        createMatch({ queueId: 440, kills: 5, deaths: 4, assists: 7 }),
        createMatch({ queueId: 440, kills: 3, deaths: 3, assists: 9 }),
        createMatch({ queueId: 440, kills: 7, deaths: 2, assists: 3 }),
        createMatch({ queueId: 440, kills: 9, deaths: 1, assists: 6 }),
      ];
      const aram: MatchHistoryEntry[] = [
        createMatch({ queueId: 450, lane: '', kills: 10, deaths: 5, assists: 8 }),
        createMatch({ queueId: 450, lane: '', kills: 6, deaths: 6, assists: 10 }),
        createMatch({ queueId: 450, lane: '', kills: 4, deaths: 4, assists: 6 }),
        createMatch({ queueId: 450, lane: '', kills: 8, deaths: 3, assists: 9 }),
      ];

      // A ordem cronologica (mais antiga -> mais recente) coloca a fila com MENOS
      // partidas (420, 3 partidas) primeiro. Isso faz com que ela seja o primeiro
      // grupo inserido no Map interno do groupAndBuild — se a ordenacao por
      // matchesPlayed nao estivesse implementada, ela apareceria primeiro no
      // resultado. entriesDesc e construido invertendo essa ordem cronologica,
      // como um historico real (mais recente primeiro).
      const chronological = [...soloDuo, ...flex, ...aram];
      const entriesDesc = [...chronological].reverse();

      const result = buildPlayerProfile(entriesDesc);

      expect(result.byQueue).toHaveLength(3);
      expect(result.byQueue.map((d) => d.label)).toEqual([
        'Ranked Flex',
        'ARAM',
        'Ranked Solo/Duo',
      ]);
      expect(result.byQueue.map((d) => d.matchesPlayed)).toEqual([5, 4, 3]);
    });
  });

  describe('Ordem cronologica usada no calculo de tendencia', () => {
    it('deve analisar a tendencia na ordem cronologica correta (mais antiga primeiro), nao na ordem de entrada invertida', () => {
      // 5 partidas antigas de baixa performance seguidas por 5 partidas recentes de
      // alta performance, na ordem CRONOLOGICA. CS/gold/vision/teamKills sao
      // mantidos identicos entre os dois grupos para isolar o efeito do KDA:
      // performanceScore_antiga ~= 48.7, performanceScore_recente ~= 77.0
      // (kdaScore antigo = min(100, (5/3)*20) ~= 33.3; kdaScore recente = min(100, 7.5*20) = 100, capado).
      // Se o motor usasse a ordem de entrada (entriesDesc, mais recente primeiro)
      // em vez de reverte-la para cronologica, a janela "recente" do TrendEngine
      // pegaria as partidas antigas (baixa performance) e a classificacao viraria
      // 'caindo' em vez de 'subindo'.
      const oldMatches: MatchHistoryEntry[] = Array.from({ length: 5 }, () =>
        createMatch({
          kills: 2,
          deaths: 3,
          assists: 3,
          cs: 180,
          goldEarned: 9600,
          visionScore: 39,
          teamKills: 18,
        }),
      );
      const recentMatches: MatchHistoryEntry[] = Array.from({ length: 5 }, () =>
        createMatch({
          kills: 8,
          deaths: 2,
          assists: 7,
          cs: 180,
          goldEarned: 9600,
          visionScore: 39,
          teamKills: 18,
        }),
      );

      const chronological = [...oldMatches, ...recentMatches];
      const entriesDesc = [...chronological].reverse();

      const result = buildPlayerProfile(entriesDesc);

      expect(result.global?.trend.classification).toBe('subindo');
      expect(result.global?.trend.delta).toBeGreaterThan(20);
      expect(result.global?.trend.delta).toBeLessThan(35);
    });
  });
});
