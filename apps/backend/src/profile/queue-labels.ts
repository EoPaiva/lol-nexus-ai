const QUEUE_LABELS: Record<number, string> = {
  400: 'Normal Draft',
  420: 'Ranked Solo/Duo',
  430: 'Normal Blind',
  440: 'Ranked Flex',
  450: 'ARAM',
  700: 'Clash',
  1750: 'Arena',
};

export function queueLabel(queueId: number): string {
  return QUEUE_LABELS[queueId] ?? `Fila ${queueId}`;
}
