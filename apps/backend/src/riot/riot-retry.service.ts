import { Inject, Injectable } from '@nestjs/common';
import { LoggerService } from '../logger/logger.service';
import { RiotApiError } from './riot-api.error';
import { RIOT_RETRY_SLEEP, RiotSleep } from './riot.constants';

const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 500;

@Injectable()
export class RiotRetryService {
  constructor(
    @Inject(RIOT_RETRY_SLEEP) private readonly sleep: RiotSleep,
    private readonly logger: LoggerService,
  ) {}

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    let attempt = 0;
    for (;;) {
      try {
        return await fn();
      } catch (err) {
        attempt += 1;
        if (!(err instanceof RiotApiError) || !this.isRetryable(err) || attempt >= MAX_ATTEMPTS) {
          throw err;
        }
        const delayMs =
          err.retryAfterSeconds !== undefined
            ? err.retryAfterSeconds * 1000
            : BASE_DELAY_MS * 2 ** (attempt - 1);
        this.logger.warn(`Retentando chamada Riot (tentativa ${attempt})`, 'RiotRetry', {
          delayMs,
          status: err.status,
        });
        await this.sleep(delayMs);
      }
    }
  }

  private isRetryable(err: RiotApiError): boolean {
    return err.status === 429 || err.status >= 500;
  }
}
