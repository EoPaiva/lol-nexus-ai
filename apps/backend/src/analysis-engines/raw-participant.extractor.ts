import { RiotMatchDto } from '../riot/riot-gateway.dto';
import { RawParticipantStats, RawTeamObjectives } from './raw-match.types';

export function extractParticipantStats(
  rawMatch: RiotMatchDto,
  puuid: string,
): RawParticipantStats {
  const participantsData = rawMatch.info.participants as Array<Record<string, unknown>>;
  const participant = participantsData.find((p) => (p.puuid as string) === puuid);

  if (!participant) {
    throw new Error(`Participant with puuid ${puuid} not found in match`);
  }

  return {
    puuid: (participant.puuid as string) ?? puuid,
    teamId: (participant.teamId as number) ?? 0,
    teamPosition: (participant.teamPosition as string) ?? '',
    win: (participant.win as boolean) ?? false,
    physicalDamageDealtToChampions: (participant.physicalDamageDealtToChampions as number) ?? 0,
    magicDamageDealtToChampions: (participant.magicDamageDealtToChampions as number) ?? 0,
    trueDamageDealtToChampions: (participant.trueDamageDealtToChampions as number) ?? 0,
    totalDamageDealtToChampions: (participant.totalDamageDealtToChampions as number) ?? 0,
    totalDamageTaken: (participant.totalDamageTaken as number) ?? 0,
    damageSelfMitigated: (participant.damageSelfMitigated as number) ?? 0,
    damageDealtToBuildings: (participant.damageDealtToBuildings as number) ?? 0,
    damageDealtToObjectives: (participant.damageDealtToObjectives as number) ?? 0,
    damageDealtToTurrets: (participant.damageDealtToTurrets as number) ?? 0,
    totalMinionsKilled: (participant.totalMinionsKilled as number) ?? 0,
    neutralMinionsKilled: (participant.neutralMinionsKilled as number) ?? 0,
    wardsPlaced: (participant.wardsPlaced as number) ?? 0,
    wardsKilled: (participant.wardsKilled as number) ?? 0,
    visionWardsBoughtInGame: (participant.visionWardsBoughtInGame as number) ?? 0,
    visionScore: (participant.visionScore as number) ?? 0,
    turretKills: (participant.turretKills as number) ?? 0,
    inhibitorKills: (participant.inhibitorKills as number) ?? 0,
  };
}

export function extractTeamObjectives(
  rawMatch: RiotMatchDto,
  teamId: number,
): RawTeamObjectives {
  const teamsData = rawMatch.info.teams as Array<Record<string, unknown>>;
  const team = teamsData.find((t) => (t.teamId as number) === teamId);

  // Filas fora do formato classico (ex.: Arena, queueId 1750) podem nao ter uma entrada
  // de time por teamId de participante -- degrada pra zeros em vez de lancar, mesmo
  // principio de "nunca NaN/nunca throw em dado externo incompleto" ja usado nos demais
  // campos desta extractor.
  if (!team) {
    return {
      teamId,
      win: false,
      dragonKills: 0,
      baronKills: 0,
      riftHeraldKills: 0,
      towerKills: 0,
      inhibitorKills: 0,
    };
  }

  const objectives = team.objectives as Record<string, Record<string, unknown>>;

  return {
    teamId: (team.teamId as number) ?? teamId,
    win: (team.win as boolean) ?? false,
    dragonKills: ((objectives?.dragon?.kills as number) ?? 0),
    baronKills: ((objectives?.baron?.kills as number) ?? 0),
    riftHeraldKills: ((objectives?.riftHerald?.kills as number) ?? 0),
    towerKills: ((objectives?.tower?.kills as number) ?? 0),
    inhibitorKills: ((objectives?.inhibitor?.kills as number) ?? 0),
  };
}
