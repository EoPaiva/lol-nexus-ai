import { Injectable, LoggerService as NestLoggerService } from '@nestjs/common';
import { LoggerService } from './logger.service';

@Injectable()
export class NestLoggerAdapter implements NestLoggerService {
  constructor(private readonly logger: LoggerService) {}

  log(message: unknown, context?: string): void {
    this.logger.info(this.stringify(message), context);
  }

  error(message: unknown, trace?: string, context?: string): void {
    this.logger.error(this.stringify(message), context, trace !== undefined ? { trace } : undefined);
  }

  warn(message: unknown, context?: string): void {
    this.logger.warn(this.stringify(message), context);
  }

  debug(message: unknown, context?: string): void {
    this.logger.debug(this.stringify(message), context);
  }

  verbose(message: unknown, context?: string): void {
    this.logger.debug(this.stringify(message), context);
  }

  fatal(message: unknown, context?: string): void {
    this.logger.fatal(this.stringify(message), context);
  }

  private stringify(message: unknown): string {
    if (typeof message === 'string') {
      return message;
    }
    if (message instanceof Error) {
      return message.stack ?? message.message;
    }
    return JSON.stringify(message);
  }
}
