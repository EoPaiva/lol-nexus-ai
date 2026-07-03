import { HealthCheckError } from '@nestjs/terminus';
import { CircuitState, RiotCircuitBreakerService } from './riot-circuit-breaker.service';
import { RiotHealthIndicator } from './riot-health.indicator';

describe('RiotHealthIndicator', () => {
  const makeBreaker = (state: CircuitState): RiotCircuitBreakerService =>
    ({ currentState: state }) as unknown as RiotCircuitBreakerService;

  it('reporta up quando o circuito está fechado', () => {
    const indicator = new RiotHealthIndicator(makeBreaker(CircuitState.Closed));
    const result = indicator.isHealthy('riot');
    expect(result.riot.status).toBe('up');
  });

  it('reporta up quando o circuito está half-open', () => {
    const indicator = new RiotHealthIndicator(makeBreaker(CircuitState.HalfOpen));
    expect(indicator.isHealthy('riot').riot.status).toBe('up');
  });

  it('lança HealthCheckError quando o circuito está aberto', () => {
    const indicator = new RiotHealthIndicator(makeBreaker(CircuitState.Open));
    expect(() => indicator.isHealthy('riot')).toThrow(HealthCheckError);
  });
});
