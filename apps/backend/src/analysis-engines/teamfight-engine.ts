import { TimelineEvent } from './raw-match.types';

export const TEAMFIGHT_TIME_WINDOW_MS = 15_000;
export const TEAMFIGHT_DISTANCE_THRESHOLD = 4000;
export const MIN_KILLS_FOR_TEAMFIGHT = 3;

export interface Teamfight {
  startTimestamp: number;
  endTimestamp: number;
  kills: number;
  participantIds: Set<number>;
  killsByTeam: Record<number, number>;
}

type ChampionKillEvent = Extract<TimelineEvent, { type: 'CHAMPION_KILL' }>;

function euclideanDistance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

export function detectTeamfights(
  championKillEvents: ChampionKillEvent[],
  participantIdToTeamId: Map<number, number>,
): Teamfight[] {
  if (championKillEvents.length === 0) {
    return [];
  }

  // Sort events by timestamp ascending
  const sortedEvents = [...championKillEvents].sort((a, b) => a.timestamp - b.timestamp);

  const teamfights: Teamfight[] = [];
  let currentCluster: ChampionKillEvent[] = [];

  for (const event of sortedEvents) {
    if (currentCluster.length === 0) {
      // Start a new cluster with this event
      currentCluster.push(event);
    } else {
      // Compare with the last event in the current cluster
      const lastEvent = currentCluster[currentCluster.length - 1];
      const timeDiff = event.timestamp - lastEvent.timestamp;
      const distance = euclideanDistance(event.position, lastEvent.position);

      if (timeDiff <= TEAMFIGHT_TIME_WINDOW_MS && distance <= TEAMFIGHT_DISTANCE_THRESHOLD) {
        // Event belongs to the current cluster
        currentCluster.push(event);
      } else {
        // Close the current cluster and start a new one
        const processedFight = processCluster(currentCluster, participantIdToTeamId);
        if (processedFight !== null) {
          teamfights.push(processedFight);
        }
        currentCluster = [event];
      }
    }
  }

  // Process the last cluster
  const lastProcessedFight = processCluster(currentCluster, participantIdToTeamId);
  if (lastProcessedFight !== null) {
    teamfights.push(lastProcessedFight);
  }

  return teamfights;
}

function processCluster(
  cluster: ChampionKillEvent[],
  participantIdToTeamId: Map<number, number>,
): Teamfight | null {
  if (cluster.length < MIN_KILLS_FOR_TEAMFIGHT) {
    return null;
  }

  const participantIds = new Set<number>();
  const killsByTeamMap = new Map<number, number>();

  for (const event of cluster) {
    // Add killer
    participantIds.add(event.killerId);

    // Add victim
    participantIds.add(event.victimId);

    // Add assists
    for (const assistingId of event.assistingParticipantIds) {
      participantIds.add(assistingId);
    }

    // Count kill for the killer's team
    const killerTeam = participantIdToTeamId.get(event.killerId);
    if (killerTeam !== undefined) {
      killsByTeamMap.set(killerTeam, (killsByTeamMap.get(killerTeam) ?? 0) + 1);
    }
  }

  // Convert map to plain record
  const killsByTeam: Record<number, number> = {};
  for (const [teamId, count] of killsByTeamMap) {
    killsByTeam[teamId] = count;
  }

  return {
    startTimestamp: cluster[0].timestamp,
    endTimestamp: cluster[cluster.length - 1].timestamp,
    kills: cluster.length,
    participantIds,
    killsByTeam,
  };
}

export function participationRate(fight: Teamfight, participantId: number): boolean {
  return fight.participantIds.has(participantId);
}
