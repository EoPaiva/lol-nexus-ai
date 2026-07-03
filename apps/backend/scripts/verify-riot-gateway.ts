import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { LoggerService } from '../src/logger/logger.service';
import { RIOT_PLATFORM_REGIONS, RiotPlatformRegion } from '../src/riot/riot-region';
import { RiotGatewayService } from '../src/riot/riot-gateway.service';

function isValidRegion(value: string): value is RiotPlatformRegion {
  return (RIOT_PLATFORM_REGIONS as readonly string[]).includes(value);
}

async function main(): Promise<void> {
  const [gameName, tagLine, region] = process.argv.slice(2);
  if (gameName === undefined || tagLine === undefined || region === undefined) {
    process.stderr.write(
      'Uso: pnpm verify:riot <gameName> <tagLine> <region>\nExemplo: pnpm verify:riot "Faker" "KR1" KR\n',
    );
    process.exitCode = 1;
    return;
  }
  if (!isValidRegion(region)) {
    process.stderr.write(`Região inválida: ${region}. Válidas: ${RIOT_PLATFORM_REGIONS.join(', ')}\n`);
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.createApplicationContext(AppModule);
  const logger = app.get(LoggerService);
  const gateway = app.get(RiotGatewayService);

  try {
    const account = await gateway.getAccountByRiotId(gameName, tagLine, region);
    logger.info('Conta encontrada', 'VerifyRiotGateway', { account });

    const matchIds = await gateway.getMatchIdsByPuuid(account.puuid, region, 5);
    logger.info('Partidas recentes', 'VerifyRiotGateway', { matchIds });

    if (matchIds.length > 0) {
      const match = await gateway.getMatchById(matchIds[0], region);
      logger.info('Detalhe da primeira partida', 'VerifyRiotGateway', {
        matchId: match.metadata.matchId,
        participantCount: match.metadata.participants.length,
      });
    }
  } finally {
    await app.close();
  }
}

void main();
