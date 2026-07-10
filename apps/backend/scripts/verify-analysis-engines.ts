import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { LoggerService } from '../src/logger/logger.service';
import { MatchRepository } from '../src/matches/match.repository';
import { MatchTimelineRepository } from '../src/match-timeline/match-timeline.repository';
import { RiotAccountRepository } from '../src/riot-accounts/riot-account.repository';
import { extractParticipantStats, extractTeamObjectives } from '../src/analysis-engines/raw-participant.extractor';
import { extractFrames, participantIdForPuuid } from '../src/analysis-engines/raw-timeline.extractor';
import {
  summarizeTeamObjectives,
  countObjectiveParticipation,
  hasSoul,
} from '../src/analysis-engines/objective-engine';
import {
  computeWardEfficiency,
  computeVisionScorePerMin,
  countWardEvents,
} from '../src/analysis-engines/vision-engine';
import { computeDamageDistribution, computeDamagePerMin, computeMitigationRatio } from '../src/analysis-engines/damage-engine';
import { buildGoldCurve, detectPowerSpikes } from '../src/analysis-engines/gold-engine';
import { computeLaneJungleSplit, buildCsCurve, computeCsPerMin } from '../src/analysis-engines/farm-engine';
import { splitGamePhases, findLaneOpponent } from '../src/analysis-engines/lane-analyzer';
import { detectTeamfights } from '../src/analysis-engines/teamfight-engine';
import { RiotMatchDto, RiotMatchTimelineDto } from '../src/riot/riot-gateway.dto';
import { TimelineEvent } from '../src/analysis-engines/raw-match.types';

async function main(): Promise<void> {
  const [matchId, riotAccountId] = process.argv.slice(2);
  if (matchId === undefined || riotAccountId === undefined) {
    process.stderr.write('Uso: pnpm verify:analysis <matchId> <riotAccountId>\n');
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.createApplicationContext(AppModule);
  const logger = app.get(LoggerService);
  const matchRepository = app.get(MatchRepository);
  const matchTimelineRepository = app.get(MatchTimelineRepository);
  const riotAccountRepository = app.get(RiotAccountRepository);

  try {
    // Load match
    const match = await matchRepository.findById(matchId);
    if (!match) {
      logger.warn('Partida não encontrada', 'VerifyAnalysisEngines', { matchId });
      return;
    }

    // Load riot account
    const riotAccount = await riotAccountRepository.findActiveById(riotAccountId);
    if (!riotAccount) {
      logger.warn('Conta Riot não encontrada', 'VerifyAnalysisEngines', { riotAccountId });
      return;
    }

    // Extract participant stats and team objectives (from match data)
    const rawMatchData = match.rawData as unknown as RiotMatchDto;
    const stats = extractParticipantStats(rawMatchData, riotAccount.puuid);
    const teamObjectives = extractTeamObjectives(rawMatchData, stats.teamId);

    // Objective engine
    const damageDistribution = computeDamageDistribution(stats);
    const objectiveSummary = summarizeTeamObjectives(teamObjectives);
    const teamHasSoul = hasSoul(teamObjectives);

    // Vision engine (stats-based)
    const wardEfficiency = computeWardEfficiency(stats.wardsPlaced, stats.wardsKilled);
    const gameDurationSeconds = match.gameDuration;
    const visionScorePerMin = computeVisionScorePerMin(stats.visionScore, gameDurationSeconds);

    // Damage engine
    const damagePerMin = computeDamagePerMin(stats.totalDamageDealtToChampions, gameDurationSeconds);
    const mitigationRatio = computeMitigationRatio(stats.damageSelfMitigated, stats.totalDamageTaken);

    // Farm engine (stats-based)
    const farmSplit = computeLaneJungleSplit(stats.totalMinionsKilled, stats.neutralMinionsKilled);
    const csPerMin = computeCsPerMin(stats.totalMinionsKilled, gameDurationSeconds);

    // Log stats-based engines results
    logger.info('Engines sem dependência de timeline executados', 'VerifyAnalysisEngines', {
      objectives: objectiveSummary,
      hasSoul: teamHasSoul,
      damageDistribution,
      wardEfficiency,
      visionScorePerMin,
      damagePerMin,
      mitigationRatio,
      farmSplit,
      csPerMin,
    });

    // Load timeline
    const timeline = await matchTimelineRepository.findByMatchId(matchId);
    if (!timeline) {
      logger.warn(
        'Timeline não persistida; engines dependentes de timeline serão pulados',
        'VerifyAnalysisEngines',
        { matchId },
      );
      return;
    }

    // Timeline-dependent engines
    const rawTimelineData = timeline.rawData as unknown as RiotMatchTimelineDto;
    const participantId = participantIdForPuuid(rawTimelineData, riotAccount.puuid);
    const frames = extractFrames(rawTimelineData);
    const allEvents = frames.flatMap((f) => f.events);

    // Objective engine (timeline-based: participation)
    const objectiveParticipation = countObjectiveParticipation(allEvents, participantId);

    // Vision engine (timeline-based: events)
    const wardEvents = countWardEvents(allEvents, participantId);

    // Teamfight engine
    const championKillEvents = allEvents.filter(
      (e): e is Extract<TimelineEvent, { type: 'CHAMPION_KILL' }> => e.type === 'CHAMPION_KILL',
    );

    // Build participantIdToTeamId map for teamfight engine
    const participantsArray = rawMatchData.info.participants as Array<Record<string, unknown>>;
    const participantIdToTeamId = new Map<number, number>();
    for (let i = 0; i < participantsArray.length; i++) {
      const participant = participantsArray[i];
      const pId = (participant.participantId as number) ?? i + 1; // fallback pro indice so se o campo faltar
      const teamId = (participant.teamId as number) ?? 0;
      participantIdToTeamId.set(pId, teamId);
    }

    const teamfights = detectTeamfights(championKillEvents, participantIdToTeamId);

    // Gold and CS curves - map participantFrames with their corresponding timestamps
    const participantFramesWithTimestamps = frames
      .map((f) => ({
        pf: f.participantFrames.find((pf) => pf.participantId === participantId),
        timestamp: f.timestamp,
      }))
      .filter((x) => x.pf !== undefined);

    const filteredParticipantFrames = participantFramesWithTimestamps.map((x) => x.pf!);
    const filteredTimestamps = participantFramesWithTimestamps.map((x) => x.timestamp);

    const goldCurve = buildGoldCurve(filteredParticipantFrames, filteredTimestamps);
    const csCurve = buildCsCurve(filteredParticipantFrames, filteredTimestamps);

    // Power spikes
    const powerSpikes = detectPowerSpikes(goldCurve);

    // Game phases
    const gamePhases = splitGamePhases(frames);

    // Lane analyzer
    const allParticipantsStats = (rawMatchData.info.participants as Array<Record<string, unknown>>).map((p) =>
      extractParticipantStats(rawMatchData, (p.puuid as string) ?? ''),
    );
    const laneOpponent = findLaneOpponent(allParticipantsStats, stats);

    // Log timeline-based engines results
    logger.info('Engines com dependência de timeline executados', 'VerifyAnalysisEngines', {
      objectiveParticipation,
      wardEvents,
      teamfightsDetected: teamfights.length,
      powerSpikesCount: powerSpikes.length,
      powerSpikeTimestamps: powerSpikes,
      gamePhases: {
        earlyFrames: gamePhases.early.length,
        midFrames: gamePhases.mid.length,
        lateFrames: gamePhases.late.length,
      },
      laneOpponentFound: laneOpponent !== null,
      goldCurveLength: goldCurve.length,
      csCurveLength: csCurve.length,
    });
  } finally {
    await app.close();
  }
}

void main();
