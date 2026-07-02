import { Global, Module } from '@nestjs/common';
import pino from 'pino';
import { AppConfigService } from '../config/app-config.service';
import { LoggerService, PINO_LOGGER } from './logger.service';
import { NestLoggerAdapter } from './nest-logger.adapter';

@Global()
@Module({
  providers: [
    {
      provide: PINO_LOGGER,
      useFactory: (config: AppConfigService) =>
        pino({
          level: config.isProduction ? 'info' : 'debug',
          serializers: { err: pino.stdSerializers.err },
        }),
      inject: [AppConfigService],
    },
    LoggerService,
    NestLoggerAdapter,
  ],
  exports: [LoggerService, NestLoggerAdapter],
})
export class LoggerModule {}
