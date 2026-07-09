import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { LoggerService } from '../src/logger/logger.service';
import { AiCoachService } from '../src/ai-coach/ai-coach.service';

async function main(): Promise<void> {
  const [matchId, riotAccountId] = process.argv.slice(2);
  if (matchId === undefined || riotAccountId === undefined) {
    process.stderr.write('Uso: pnpm verify:coach <matchId> <riotAccountId>\n');
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.createApplicationContext(AppModule);
  const logger = app.get(LoggerService);
  const aiCoach = app.get(AiCoachService);

  try {
    const analysis = await aiCoach.analyzeMatch(matchId, riotAccountId);
    logger.info('Análise de IA gerada', 'VerifyAiCoach', { ...analysis });
  } finally {
    await app.close();
  }
}

void main();
