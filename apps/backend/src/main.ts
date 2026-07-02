import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { AppConfigService } from './config/app-config.service';
import { LoggerService } from './logger/logger.service';
import { NestLoggerAdapter } from './logger/nest-logger.adapter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(NestLoggerAdapter));
  const config = app.get(AppConfigService);
  const logger = app.get(LoggerService);
  await app.listen(config.port);
  logger.info(`Aplicação iniciada na porta ${config.port}`, 'Bootstrap');
}

void bootstrap();
