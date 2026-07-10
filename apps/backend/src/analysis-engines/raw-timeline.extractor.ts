import { RiotMatchTimelineDto } from '../riot/riot-gateway.dto';
import { TimelineEvent, TimelineFrame } from './raw-match.types';

export function extractFrames(rawTimeline: RiotMatchTimelineDto): TimelineFrame[] {
  const framesData = rawTimeline.info.frames;

  return framesData.map((frame) => {
    const eventsData = frame.events as Array<Record<string, unknown>>;
    const typedEvents = eventsData
      .map((event): TimelineEvent | null => {
        const type = event.type as string;

        switch (type) {
          case 'CHAMPION_KILL':
            return {
              type: 'CHAMPION_KILL',
              timestamp: (event.timestamp as number) ?? 0,
              killerId: (event.killerId as number) ?? 0,
              victimId: (event.victimId as number) ?? 0,
              assistingParticipantIds: (event.assistingParticipantIds as number[]) ?? [],
              position: (event.position as { x: number; y: number }) ?? { x: 0, y: 0 },
            };
          case 'ELITE_MONSTER_KILL':
            return {
              type: 'ELITE_MONSTER_KILL',
              timestamp: (event.timestamp as number) ?? 0,
              killerId: (event.killerId as number) ?? 0,
              monsterType: (event.monsterType as string) ?? '',
              monsterSubType: event.monsterSubType as string | undefined,
              position: (event.position as { x: number; y: number }) ?? { x: 0, y: 0 },
            };
          case 'BUILDING_KILL':
            return {
              type: 'BUILDING_KILL',
              timestamp: (event.timestamp as number) ?? 0,
              killerId: (event.killerId as number) ?? 0,
              buildingType: (event.buildingType as string) ?? '',
              laneType: (event.laneType as string) ?? '',
              towerType: event.towerType as string | undefined,
              position: (event.position as { x: number; y: number }) ?? { x: 0, y: 0 },
            };
          case 'WARD_PLACED':
            return {
              type: 'WARD_PLACED',
              timestamp: (event.timestamp as number) ?? 0,
              creatorId: (event.creatorId as number) ?? 0,
              wardType: (event.wardType as string) ?? '',
            };
          case 'WARD_KILL':
            return {
              type: 'WARD_KILL',
              timestamp: (event.timestamp as number) ?? 0,
              killerId: (event.killerId as number) ?? 0,
              wardType: (event.wardType as string) ?? '',
            };
          default:
            return null;
        }
      })
      .filter((e): e is TimelineEvent => e !== null);

    // Na Riot Timeline-V5 API, participantFrames é um objeto indexado por participantId
    // ("1".."10"), não um array — diferente de info.participants/info.teams do endpoint
    // de Match, que são arrays de verdade.
    const participantFramesData = Object.values(
      frame.participantFrames as Record<string, Record<string, unknown>>,
    );
    const participantFrames = participantFramesData.map((pf) => ({
      participantId: (pf.participantId as number) ?? 0,
      totalGold: (pf.totalGold as number) ?? 0,
      currentGold: (pf.currentGold as number) ?? 0,
      level: (pf.level as number) ?? 0,
      xp: (pf.xp as number) ?? 0,
      minionsKilled: (pf.minionsKilled as number) ?? 0,
      jungleMinionsKilled: (pf.jungleMinionsKilled as number) ?? 0,
      position: (pf.position as { x: number; y: number } | null) ?? null,
    }));

    return {
      timestamp: (frame.timestamp as number) ?? 0,
      participantFrames,
      events: typedEvents,
    };
  });
}

export function participantIdForPuuid(rawTimeline: RiotMatchTimelineDto, puuid: string): number {
  const index = rawTimeline.metadata.participants.indexOf(puuid);

  if (index === -1) {
    throw new Error(`Participant with puuid ${puuid} not found in timeline`);
  }

  return index + 1;
}
