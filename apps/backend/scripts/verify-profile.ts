import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { LoggerService } from '../src/logger/logger.service';
import { ProfileService } from '../src/profile/profile.service';

async function main(): Promise<void> {
  const [riotAccountId] = process.argv.slice(2);
  if (riotAccountId === undefined) {
    process.stderr.write('Uso: pnpm verify:profile <riotAccountId>\n');
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.createApplicationContext(AppModule);
  const logger = app.get(LoggerService);
  const profileService = app.get(ProfileService);

  try {
    const profile = await profileService.buildProfile(riotAccountId);
    logger.info('Perfil calculado', 'VerifyProfile', { ...profile });
  } finally {
    await app.close();
  }
}

void main();
