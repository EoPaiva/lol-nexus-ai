import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { LoggerService } from '../src/logger/logger.service';
import { PostGameReportService } from '../src/post-game-report/post-game-report.service';

async function main(): Promise<void> {
  const [matchId, riotAccountId] = process.argv.slice(2);
  if (matchId === undefined || riotAccountId === undefined) {
    process.stderr.write('Uso: pnpm verify:report <matchId> <riotAccountId>\n');
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.createApplicationContext(AppModule);
  const logger = app.get(LoggerService);
  const postGameReport = app.get(PostGameReportService);

  try {
    const report = await postGameReport.buildReport(matchId, riotAccountId);
    logger.info('Relatório pós-partida gerado', 'VerifyPostGameReport', { ...report });
  } finally {
    await app.close();
  }
}

void main();
