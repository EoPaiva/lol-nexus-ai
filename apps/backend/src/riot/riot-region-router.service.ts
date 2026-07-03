import { Injectable } from '@nestjs/common';
import { RiotContinentalRegion, RiotPlatformRegion } from './riot-region';

const CONTINENTAL_BY_PLATFORM: Record<RiotPlatformRegion, RiotContinentalRegion> = {
  NA1: 'americas',
  BR1: 'americas',
  LA1: 'americas',
  LA2: 'americas',
  OC1: 'americas',
  KR: 'asia',
  JP1: 'asia',
  EUN1: 'europe',
  EUW1: 'europe',
  TR1: 'europe',
  RU: 'europe',
};

@Injectable()
export class RiotRegionRouter {
  platformHost(region: RiotPlatformRegion): string {
    return region.toLowerCase();
  }

  continentalHost(region: RiotPlatformRegion): RiotContinentalRegion {
    return CONTINENTAL_BY_PLATFORM[region];
  }
}
