import { Injectable } from '@nestjs/common';
import { RiotAccountDto, RiotMatchDto, RiotLeagueEntryDto, RiotMatchTimelineDto } from './riot-gateway.dto';
import { RiotCacheService } from './riot-cache.service';
import { RiotCircuitBreakerService } from './riot-circuit-breaker.service';
import { RiotHttpClient } from './riot-http-client.service';
import { RiotRateLimiterService } from './riot-rate-limiter.service';
import { RiotPlatformRegion } from './riot-region';
import { RiotRegionRouter } from './riot-region-router.service';
import { RiotRetryService } from './riot-retry.service';

const ACCOUNT_TTL_SECONDS = 3600;
const MATCH_TTL_SECONDS = 604_800;

@Injectable()
export class RiotGatewayService {
  constructor(
    private readonly http: RiotHttpClient,
    private readonly rateLimiter: RiotRateLimiterService,
    private readonly retry: RiotRetryService,
    private readonly circuitBreaker: RiotCircuitBreakerService,
    private readonly cache: RiotCacheService,
    private readonly regionRouter: RiotRegionRouter,
  ) {}

  async getAccountByRiotId(
    gameName: string,
    tagLine: string,
    region: RiotPlatformRegion,
  ): Promise<RiotAccountDto> {
    const host = this.regionRouter.continentalHost(region);
    const cacheKey = `riot:account:${host}:${gameName}:${tagLine}`;
    return this.cache.getOrSet(cacheKey, ACCOUNT_TTL_SECONDS, () =>
      this.guarded(() =>
        this.http.request<RiotAccountDto>(
          host,
          `/riot/account/v1/accounts/by-riot-id/${gameName}/${tagLine}`,
        ),
      ),
    );
  }

  async getMatchIdsByPuuid(puuid: string, region: RiotPlatformRegion, count = 20): Promise<string[]> {
    const host = this.regionRouter.continentalHost(region);
    return this.guarded(() =>
      this.http.request<string[]>(host, `/lol/match/v5/matches/by-puuid/${puuid}/ids?count=${count}`),
    );
  }

  async getMatchById(matchId: string, region: RiotPlatformRegion): Promise<RiotMatchDto> {
    const host = this.regionRouter.continentalHost(region);
    const cacheKey = `riot:match:${matchId}`;
    return this.cache.getOrSet(cacheKey, MATCH_TTL_SECONDS, () =>
      this.guarded(() => this.http.request<RiotMatchDto>(host, `/lol/match/v5/matches/${matchId}`)),
    );
  }

  async getMatchTimeline(matchId: string, region: RiotPlatformRegion): Promise<RiotMatchTimelineDto> {
    const host = this.regionRouter.continentalHost(region);
    const cacheKey = `riot:timeline:${matchId}`;
    return this.cache.getOrSet(cacheKey, MATCH_TTL_SECONDS, () =>
      this.guarded(() => this.http.request<RiotMatchTimelineDto>(host, `/lol/match/v5/matches/${matchId}/timeline`)),
    );
  }

  async getLeagueEntriesByPuuid(
    puuid: string,
    region: RiotPlatformRegion,
  ): Promise<RiotLeagueEntryDto[]> {
    const host = this.regionRouter.platformHost(region);
    return this.guarded(() =>
      this.http.request<RiotLeagueEntryDto[]>(host, `/lol/league/v4/entries/by-puuid/${puuid}`),
    );
  }

  private guarded<T>(fn: () => Promise<T>): Promise<T> {
    return this.circuitBreaker.execute(() =>
      this.retry.execute(async () => {
        await this.rateLimiter.acquire();
        return fn();
      }),
    );
  }
}
