import {
  clamp,
  average,
  coefficientOfVariation,
  computeWinrate,
} from './profile-math.util';

describe('profile-math.util', () => {
  describe('clamp', () => {
    it('should clamp value below minimum', () => {
      expect(clamp(2, 5, 10)).toBe(5);
    });

    it('should clamp value above maximum', () => {
      expect(clamp(15, 5, 10)).toBe(10);
    });

    it('should return value within range unchanged', () => {
      expect(clamp(7, 5, 10)).toBe(7);
    });
  });

  describe('average', () => {
    it('should calculate average of normal array', () => {
      expect(average([2, 4, 6])).toBe(4);
    });

    it('should return 0 for empty array', () => {
      expect(average([])).toBe(0);
    });
  });

  describe('coefficientOfVariation', () => {
    it('should calculate coefficient of variation for varied values', () => {
      // For values [2, 4, 6]:
      // mean = 4
      // squared differences: (2-4)^2=4, (4-4)^2=0, (6-4)^2=4
      // variance = (4+0+4)/3 = 8/3
      // std dev = sqrt(8/3) ≈ 1.6329931618554521
      // CV = 1.6329931618554521 / 4 ≈ 0.4082482904638631
      expect(coefficientOfVariation([2, 4, 6])).toBeCloseTo(0.4082482904638631, 5);
    });

    it('should return 0 when mean is 0', () => {
      // Only value 0 gives mean 0; CV should be 0 not NaN/Infinity
      expect(coefficientOfVariation([0])).toBe(0);
    });

    it('should return 0 when all values are identical', () => {
      // No variance means CV is 0
      expect(coefficientOfVariation([5, 5, 5, 5])).toBe(0);
    });
  });

  describe('computeWinrate', () => {
    it('should calculate winrate from mix of wins and losses', () => {
      // 2 wins out of 5 entries = 40%
      const entries = [
        { win: true },
        { win: false },
        { win: true },
        { win: false },
        { win: false },
      ];
      expect(computeWinrate(entries)).toBe(40);
    });

    it('should return 0 for empty array', () => {
      expect(computeWinrate([])).toBe(0);
    });
  });
});
