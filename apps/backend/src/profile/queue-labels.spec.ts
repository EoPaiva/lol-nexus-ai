import { queueLabel } from './queue-labels';

describe('queueLabel', () => {
  it('should return the correct label for known queue IDs', () => {
    expect(queueLabel(400)).toBe('Normal Draft');
    expect(queueLabel(420)).toBe('Ranked Solo/Duo');
    expect(queueLabel(430)).toBe('Normal Blind');
    expect(queueLabel(440)).toBe('Ranked Flex');
    expect(queueLabel(450)).toBe('ARAM');
    expect(queueLabel(700)).toBe('Clash');
    expect(queueLabel(1750)).toBe('Arena');
  });

  it('should return fallback "Fila {id}" for unknown queue IDs', () => {
    expect(queueLabel(9999)).toBe('Fila 9999');
    expect(queueLabel(1)).toBe('Fila 1');
    expect(queueLabel(0)).toBe('Fila 0');
  });
});
