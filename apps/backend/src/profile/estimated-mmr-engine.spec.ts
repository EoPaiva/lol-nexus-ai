import { computeEstimatedMmr, ESTIMATED_MMR_MAX, ESTIMATED_MMR_MIN } from './estimated-mmr-engine';

describe('EstimatedMmrEngine', () => {
  describe('Inputs neutros', () => {
    it('deve retornar exatamente 1000 com valores médios (avgPerformanceScore: 50, winratePct: 50, consistencyIndex: 50, trendDelta: 0)', () => {
      const result = computeEstimatedMmr({
        avgPerformanceScore: 50,
        winratePct: 50,
        consistencyIndex: 50,
        trendDelta: 0,
      });

      expect(result).toBe(1000);
    });
  });

  describe('Desempenho e winrate altos', () => {
    it('deve retornar 1440 com avgPerformanceScore: 90, winratePct: 70, consistencyIndex: 50, trendDelta: 0', () => {
      // Cálculo: 1000 + (90-50)*8 + (70-50)*6 + (50-50)*2 + 0*3
      //        = 1000 + 40*8 + 20*6 + 0 + 0
      //        = 1000 + 320 + 120
      //        = 1440
      const result = computeEstimatedMmr({
        avgPerformanceScore: 90,
        winratePct: 70,
        consistencyIndex: 50,
        trendDelta: 0,
      });

      expect(result).toBe(1440);
    });
  });

  describe('Desempenho e winrate baixos', () => {
    it('deve retornar 640 com avgPerformanceScore: 20, winratePct: 30, consistencyIndex: 50, trendDelta: 0', () => {
      // Cálculo: 1000 + (20-50)*8 + (30-50)*6 + (50-50)*2 + 0*3
      //        = 1000 + (-30)*8 + (-20)*6 + 0 + 0
      //        = 1000 - 240 - 120
      //        = 640
      const result = computeEstimatedMmr({
        avgPerformanceScore: 20,
        winratePct: 30,
        consistencyIndex: 50,
        trendDelta: 0,
      });

      expect(result).toBe(640);
    });
  });

  describe('consistencyIndex null vs 50 explícito', () => {
    it('deve produzir o mesmo resultado quando consistencyIndex é null ou 50', () => {
      const resultWithNull = computeEstimatedMmr({
        avgPerformanceScore: 75,
        winratePct: 60,
        consistencyIndex: null,
        trendDelta: 10,
      });

      const resultWithFifty = computeEstimatedMmr({
        avgPerformanceScore: 75,
        winratePct: 60,
        consistencyIndex: 50,
        trendDelta: 10,
      });

      expect(resultWithNull).toBe(resultWithFifty);
    });
  });

  describe('Inputs extremos altos com clamp máximo', () => {
    it('deve retornar ESTIMATED_MMR_MAX (3000) quando valor bruto excede 3000', () => {
      // Usando trendDelta: 500 para forçar o clamp máximo
      // Cálculo: 1000 + (100-50)*8 + (100-50)*6 + (100-50)*2 + 500*3
      //        = 1000 + 50*8 + 50*6 + 50*2 + 1500
      //        = 1000 + 400 + 300 + 100 + 1500
      //        = 3300 (excede 3000, será clampado)
      const result = computeEstimatedMmr({
        avgPerformanceScore: 100,
        winratePct: 100,
        consistencyIndex: 100,
        trendDelta: 500,
      });

      // Valor bruto é 3300, portanto o clamp deve resultar em ESTIMATED_MMR_MAX
      expect(result).toBe(ESTIMATED_MMR_MAX);
      expect(result).toBe(3000);
    });
  });

  describe('Inputs extremos baixos com clamp mínimo', () => {
    it('deve retornar ESTIMATED_MMR_MIN (0) quando valor bruto é negativo', () => {
      // Cálculo: 1000 + (0-50)*8 + (0-50)*6 + (0-50)*2 + (-100)*3
      //        = 1000 + (-50)*8 + (-50)*6 + (-50)*2 + (-300)
      //        = 1000 - 400 - 300 - 100 - 300
      //        = -100 (abaixo de 0, será clampado)
      const result = computeEstimatedMmr({
        avgPerformanceScore: 0,
        winratePct: 0,
        consistencyIndex: 0,
        trendDelta: -100,
      });

      // Valor bruto é -100, portanto o clamp deve resultar em ESTIMATED_MMR_MIN
      expect(result).toBe(ESTIMATED_MMR_MIN);
      expect(result).toBe(0);
    });
  });
});
