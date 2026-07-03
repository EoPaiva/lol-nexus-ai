import { RiotRegionRouter } from './riot-region-router.service';

describe('RiotRegionRouter', () => {
  const router = new RiotRegionRouter();

  it('converte a região para o host de plataforma em minúsculas', () => {
    expect(router.platformHost('BR1')).toBe('br1');
    expect(router.platformHost('EUW1')).toBe('euw1');
  });

  it('mapeia regiões das Américas para o cluster americas', () => {
    for (const region of ['NA1', 'BR1', 'LA1', 'LA2', 'OC1'] as const) {
      expect(router.continentalHost(region)).toBe('americas');
    }
  });

  it('mapeia regiões asiáticas para o cluster asia', () => {
    expect(router.continentalHost('KR')).toBe('asia');
    expect(router.continentalHost('JP1')).toBe('asia');
  });

  it('mapeia regiões europeias para o cluster europe', () => {
    for (const region of ['EUN1', 'EUW1', 'TR1', 'RU'] as const) {
      expect(router.continentalHost(region)).toBe('europe');
    }
  });
});
