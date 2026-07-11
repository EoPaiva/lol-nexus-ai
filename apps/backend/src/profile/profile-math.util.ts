export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function coefficientOfVariation(values: number[]): number {
  const mean = average(values);
  if (mean === 0) return 0;
  const variance = average(values.map((v) => (v - mean) ** 2));
  return Math.sqrt(variance) / mean;
}

export function computeWinrate(entries: Array<{ win: boolean }>): number {
  if (entries.length === 0) return 0;
  const wins = entries.filter((e) => e.win).length;
  return (wins / entries.length) * 100;
}
