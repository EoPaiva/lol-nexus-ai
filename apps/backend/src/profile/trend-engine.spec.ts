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

  describe('Distinct non-repeating values (catches window-slicing off-by-one)', () => {
    it('should correctly compute delta with distinct values; off-by-one window bugs would produce noticeably different averages', () => {
      // 10 genuinely distinct, non-repeating values chosen to catch off-by-one errors
      // Any shift in window boundaries changes the computed average in a non-coincidental way
      //
      // Data: [15, 42, 8, 63, 27, 91, 33, 12, 78, 50]
      // windowSize = min(10, floor(10/2)) = 5
      //
      // CORRECT SLICING:
      // previous = slice(-10, -5) = indices [0-4] = [15, 42, 8, 63, 27]
      //   sum = 15+42+8+63+27 = 155 → avg = 31
      // recent = slice(-5) = indices [5-9] = [91, 33, 12, 78, 50]
      //   sum = 91+33+12+78+50 = 264 → avg = 52.8
      // delta = 52.8 - 31 = 21.8
      //
      // FULL-ARRAY STATS (for CV check):
      // mean = (15+42+8+63+27+91+33+12+78+50)/10 = 419/10 = 41.9
      // variance (of squared deviations from mean):
      //   (15-41.9)² + (42-41.9)² + (8-41.9)² + (63-41.9)² + (27-41.9)² +
      //   (91-41.9)² + (33-41.9)² + (12-41.9)² + (78-41.9)² + (50-41.9)²
      //   = 723.61 + 0.01 + 1149.21 + 445.21 + 222.01 + 2410.81 + 79.21 + 894.01 + 1303.21 + 65.61
      //   = 7293.10
      // variance = 7293.10 / 10 = 729.31
      // stddev = √729.31 ≈ 27.01
      // CV = 27.01 / 41.9 ≈ 0.644 > OSCILLATION_CV_THRESHOLD (0.4)
      // → Classification is 'oscilando' (CV check takes priority)
      //
      // OFF-BY-ONE DETECTION (if windowSize were 4 or 6):
      //   windowSize=4: previous=[42,8,63,27]→avg=35, recent=[91,33,12,78]→avg=53.5, delta=18.5 ≠ 21.8
      //   windowSize=6: previous=[15,42,8,63]→avg=32, recent=[27,91,33,12,78,50]→avg=48.5, delta=16.5 ≠ 21.8
      const performanceScores = [15, 42, 8, 63, 27, 91, 33, 12, 78, 50];

      const result = analyzeTrend(performanceScores);

      expect(result.classification).toBe('oscilando');
      expect(Math.abs(result.delta - 21.8)).toBeLessThan(0.01);
    });
  });
});
