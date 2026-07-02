import { Inject, Injectable } from '@nestjs/common';
import { Logger as PinoLogger } from 'pino';
import { correlationStorage } from './correlation.storage';

export const PINO_LOGGER = Symbol('PINO_LOGGER');

type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal';

@Injectable()
export class LoggerService {
  constructor(@Inject(PINO_LOGGER) private readonly pino: PinoLogger) {}

  debug(message: string, context?: string, meta?: Record<string, unknown>): void {
    this.write('debug', message, context, meta);
  }

  info(message: string, context?: string, meta?: Record<string, unknown>): void {
    this.write('info', message, context, meta);
  }

  warn(message: string, context?: string, meta?: Record<string, unknown>): void {
    this.write('warn', message, context, meta);
  }

  error(message: string, context?: string, meta?: Record<string, unknown>): void {
    this.write('error', message, context, meta);
  }

  fatal(message: string, context?: string, meta?: Record<string, unknown>): void {
    this.write('fatal', message, context, meta);
  }

  private write(
    level: LogLevel,
    message: string,
    context?: string,
    meta?: Record<string, unknown>,
  ): void {
    const record: Record<string, unknown> = { ...meta };
    if (context !== undefined) {
      record.context = context;
    }
    const correlationId = correlationStorage.getStore()?.correlationId;
    if (correlationId !== undefined) {
      record.correlationId = correlationId;
    }
    this.pino[level](record, message);
  }
}
