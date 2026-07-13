import { describe, it, expect } from 'vitest';
import {
  championIconUrl,
  katarinaSplashUrl,
  profileIconFallbackUrl,
} from './ddragon';

describe('ddragon', () => {
  describe('championIconUrl', () => {
    it('should build champion icon URL with correct version', () => {
      expect(championIconUrl('Katarina')).toBe(
        'https://ddragon.leagueoflegends.com/cdn/15.13.1/img/champion/Katarina.png'
      );
    });

    it('should handle different champion names', () => {
      expect(championIconUrl('Ahri')).toBe(
        'https://ddragon.leagueoflegends.com/cdn/15.13.1/img/champion/Ahri.png'
      );
    });

    it('should handle champion names with spaces and special characters', () => {
      expect(championIconUrl('Kog\'Maw')).toBe(
        'https://ddragon.leagueoflegends.com/cdn/15.13.1/img/champion/Kog\'Maw.png'
      );
    });
  });

  describe('katarinaSplashUrl', () => {
    it('should build Katarina splash URL without version', () => {
      expect(katarinaSplashUrl(0)).toBe(
        'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Katarina_0.jpg'
      );
    });

    it('should handle different skin numbers', () => {
      expect(katarinaSplashUrl(5)).toBe(
        'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Katarina_5.jpg'
      );
    });

    it('should handle high skin numbers', () => {
      expect(katarinaSplashUrl(42)).toBe(
        'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Katarina_42.jpg'
      );
    });
  });

  describe('profileIconFallbackUrl', () => {
    it('should build profile icon fallback URL with correct version', () => {
      expect(profileIconFallbackUrl()).toBe(
        'https://ddragon.leagueoflegends.com/cdn/15.13.1/img/profileicon/29.png'
      );
    });
  });
});
