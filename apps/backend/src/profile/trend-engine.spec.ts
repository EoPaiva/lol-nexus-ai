import { analyzeTrend } from './trend-engine';

describe('TrendEngine', () => {
  describe('Below minimum matches threshold (insufficient data)', () => {
    it('should return dados_insuficientes with delta 0 when given 5 scores (below MIN_MATCHES_FOR_TREND=6)', () => {
      // 5 scores < MIN_MATCHES_FOR_TREND (6)
      const performanceScores = [50, 50, 50, 50, 50];

      const result = analyzeTrend(performanceScores);

      expect(result.classification).toBe('dados_insuficientes');
      expect(result.delta).toBe(0);
    });
  });

  describe('Exactly at minimum matches threshold', () => {
    it('should return estavel with delta 0 when given exactly 6 identical scores', () => {
      // 6 scores = MIN_MATCHES_FOR_TREND (6)
      // windowSize = min(10, floor(6/2)) = 3
      // recent = last 3 = [40, 40, 40] → avg 40
      // previous = from -6 to -3 = [40, 40, 40] → avg 40
      // delta = 40 - 40 = 0
      // CV of all = 0 (no variation)
      // |delta| = 0 < TREND_STABILITY_THRESHOLD (5) → estavel
      const performanceScores = [40, 40, 40, 40, 40, 40];

      const result = analyzeTrend(performanceScores);

      expect(result.classification).toBe('estavel');
      expect(result.delta).toBe(0);
    });
  });

  describe('Recent window clearly higher than previous (upward trend)', () => {
    it('should return subindo with positive delta ~30 when recent scores are clearly higher', () => {
      // 10 scores
      // windowSize = min(10, floor(10/2)) = 5
      // previous = indices [0-4] = [40, 40, 40, 40, 40] → avg 40
      // recent = indices [5-9] = [70, 70, 70, 70, 70] → avg 70
      // delta = 70 - 40 = 30 > TREND_STABILITY_THRESHOLD (5)
      // CV of all ≈ 0.273 < OSCILLATION_CV_THRESHOLD (0.4)
      // delta > 0 → subindo
      const performanceScores = [40, 40, 40, 40, 40, 70, 70, 70, 70, 70];

      const result = analyzeTrend(performanceScores);

      expect(result.classification).toBe('subindo');
      expect(result.delta).toBe(30);
    });
  });

  describe('Recent window clearly lower than previous (downward trend)', () => {
    it('should return caindo with negative delta ~-30 when recent scores are clearly lower', () => {
      // 10 scores (reversed from previous test)
      // windowSize = min(10, floor(10/2)) = 5
      // previous = indices [0-4] = [70, 70, 70, 70, 70] → avg 70
      // recent = indices [5-9] = [40, 40, 40, 40, 40] → avg 40
      // delta = 40 - 70 = -30 < -TREND_STABILITY_THRESHOLD (5)
      // CV of all ≈ 0.273 < OSCILLATION_CV_THRESHOLD (0.4)
      // delta < 0 → caindo
      const performanceScores = [70, 70, 70, 70, 70, 40, 40, 40, 40, 40];

      const result = analyzeTrend(performanceScores);

      expect(result.classification).toBe('caindo');
      expect(result.delta).toBe(-30);
    });
  });

  describe('Small delta with low variation (stable performance)', () => {
    it('should return estavel when delta is small and CV is low', () => {
      // 10 scores with small differences
      // windowSize = min(10, floor(10/2)) = 5
      // previous = [50, 50, 50, 50, 50] → avg 50
      // recent = [51, 51, 51, 51, 51] → avg 51
      // delta = 51 - 50 = 1 < TREND_STABILITY_THRESHOLD (5)
      // CV of all ≈ 0.0099 < OSCILLATION_CV_THRESHOLD (0.4)
      // |delta| < 5 → estavel
      const performanceScores = [50, 50, 50, 50, 50, 51, 51, 51, 51, 51];

      const result = analyzeTrend(performanceScores);

      expect(result.classification).toBe('estavel');
      expect(Math.abs(result.delta - 1)).toBeLessThan(0.01);
    });
  });

  describe('High overall variation with small delta (oscillating performance)', () => {
    it('should return oscilando when CV > 0.4 even though delta between windows is small', () => {
      // 10 scores alternating between low and high
      // windowSize = min(10, floor(10/2)) = 5
      // previous = [20, 80, 20, 80, 20] → avg 44
      // recent = [25, 75, 25, 75, 25] → avg 45
      // delta = 45 - 44 = 1 (small delta, within threshold)
      // mean = 44.5
      // CV ≈ 0.608 > OSCILLATION_CV_THRESHOLD (0.4)
      // CV priority: returns oscilando even though delta is small
      const performanceScores = [
        20, 80, 20, 80, 20, 25, 75, 25, 75, 25,
      ];

      const result = analyzeTrend(performanceScores);

      expect(result.classification).toBe('oscilando');
      // delta is between windows (1), but classification is oscilando due to high overall CV
      expect(Math.abs(result.delta - 1)).toBeLessThan(0.1);
    });
  });
});
