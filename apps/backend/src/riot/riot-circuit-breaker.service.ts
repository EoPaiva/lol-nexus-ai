import { Inject, Injectable } from '@nestjs/common';
import { LoggerService } from '../logger/logger.service';
import { RIOT_CIRCUIT_CLOCK, RiotClock } from './riot.constants';

export enum CircuitState {
  Closed = 'CLOSED',
  Open = 'OPEN',
  HalfOpen = 'HALF_OPEN',
}

export class RiotCircuitOpenError extends Error {
  constructor() {
    super('Circuit breaker da Riot API está aberto');
    this.name = 'RiotCircuitOpenError';
  }
}

const FAILURE_THRESHOLD = 5;
const RESET_TIMEOUT_MS = 30_000;

@Injectable()
export class RiotCircuitBreakerService {
  private state: CircuitState = CircuitState.Closed;
  private failureCount = 0;
  private openedAt = 0;

  constructor(
    @Inject(RIOT_CIRCUIT_CLOCK) private readonly now: RiotClock,
    private readonly logger: LoggerService,
  ) {}

  get currentState(): CircuitState {
    return this.state;
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === CircuitState.Open) {
      if (this.now() - this.openedAt < RESET_TIMEOUT_MS) {
        throw new RiotCircuitOpenError();
      }
      this.state = CircuitState.HalfOpen;
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure(err);
      throw err;
    }
  }

  private onSuccess(): void {
    this.state = CircuitState.Closed;
    this.failureCount = 0;
  }

  private onFailure(err: unknown): void {
    this.failureCount += 1;
    if (this.state === CircuitState.HalfOpen || this.failureCount >= FAILURE_THRESHOLD) {
      this.state = CircuitState.Open;
      this.openedAt = this.now();
      this.logger.error('Riot circuit breaker aberto', 'RiotCircuitBreaker', {
        err,
        failureCount: this.failureCount,
      });
    }
  }
}
