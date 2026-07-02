import { Global, Module } from '@nestjs/common';
import pino from 'pino';
import { AppConfigService } from '../config/app-config.service';
import { LoggerService, PINO_LOGGER } from './logger.service';

@Global()
@Module({
  providers: [
    {
      provide: PINO_LOGGER,
      useFactory: (config: AppConfigService) =>
        pino({ level: config.isProduction ? 'info' : 'debug' }),
      inject: [AppConfigService],
    },
    LoggerService,
  ],
  exports: [LoggerService],
})
export class LoggerModule {}
