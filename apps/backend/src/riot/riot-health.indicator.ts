import { Injectable } from '@nestjs/common';
import { HealthCheckError, HealthIndicator, HealthIndicatorResult } from '@nestjs/terminus';
import { CircuitState, RiotCircuitBreakerService } from './riot-circuit-breaker.service';

@Injectable()
export class RiotHealthIndicator extends HealthIndicator {
  constructor(private readonly circuitBreaker: RiotCircuitBreakerService) {
    super();
  }

  isHealthy(key: string): HealthIndicatorResult {
    const isOpen = this.circuitBreaker.currentState === CircuitState.Open;
    const result = this.getStatus(key, !isOpen, { state: this.circuitBreaker.currentState });
    if (isOpen) {
      throw new HealthCheckError('Riot API indisponível (circuit aberto)', result);
    }
    return result;
  }
}
