export const RIOT_PLATFORM_REGIONS = [
  'BR1',
  'NA1',
  'EUW1',
  'EUN1',
  'KR',
  'JP1',
  'LA1',
  'LA2',
  'OC1',
  'TR1',
  'RU',
] as const;

export type RiotPlatformRegion = (typeof RIOT_PLATFORM_REGIONS)[number];

export type RiotContinentalRegion = 'americas' | 'asia' | 'europe';
