import { Global, Module } from '@nestjs/common';
import { RiotCacheService } from './riot-cache.service';
import { RiotCircuitBreakerService } from './riot-circuit-breaker.service';
import { RiotGatewayService } from './riot-gateway.service';
import { RiotHealthIndicator } from './riot-health.indicator';
import { RiotHttpClient } from './riot-http-client.service';
import { RiotRateLimiterService } from './riot-rate-limiter.service';
import { RiotRegionRouter } from './riot-region-router.service';
import { RiotRetryService } from './riot-retry.service';
import {
  RIOT_CIRCUIT_CLOCK,
  RIOT_FETCH,
  RIOT_RATE_LIMIT_SLEEP,
  RIOT_RETRY_SLEEP,
  defaultRiotSleep,
} from './riot.constants';

@Global()
@Module({
  providers: [
    { provide: RIOT_FETCH, useValue: fetch },
    { provide: RIOT_RETRY_SLEEP, useValue: defaultRiotSleep },
    { provide: RIOT_RATE_LIMIT_SLEEP, useValue: defaultRiotSleep },
    { provide: RIOT_CIRCUIT_CLOCK, useValue: Date.now },
    RiotRegionRouter,
    RiotHttpClient,
    RiotRetryService,
    RiotCacheService,
    RiotCircuitBreakerService,
    RiotRateLimiterService,
    RiotGatewayService,
    RiotHealthIndicator,
  ],
  exports: [RiotGatewayService, RiotHealthIndicator],
})
export class RiotModule {}
